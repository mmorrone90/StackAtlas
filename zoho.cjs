const { bill, receiptSubject } = require("./discovery.cjs");
const { parseRetryAfter } = require("./identity.cjs");
const { runPool } = require("./storage.cjs");
const mail = "https://mail.zoho.eu/api/accounts";
function issue(code, extra) {
  return Object.assign(Error(code), { code }, extra);
}
function client(config, env) {
  const id = env.ZOHO_EU_CLIENT_ID || config.zohoEU;
  if (!id || !(env.ZOHO_EU_CLIENT_SECRET || config.zohoDesktopSecret))
    return {};
  return {
    "Zoho Europe": {
      id,
      secret: env.ZOHO_EU_CLIENT_SECRET || config.zohoDesktopSecret,
      zoho: true,
      port: 43867,
      auth: "https://accounts.zoho.eu/oauth/v2/auth",
      token: "https://accounts.zoho.eu/oauth/v2/token",
      scope: "ZohoMail.accounts.READ,ZohoMail.messages.READ",
    },
  };
}
async function read(path, access, request, signal) {
  const r = await request(mail + path, {
    headers: { Authorization: "Zoho-oauthtoken " + access },
    signal: signal
      ? AbortSignal.any([signal, AbortSignal.timeout(25000)])
      : AbortSignal.timeout(25000),
    redirect: "error",
  });
  if (!r.ok) {
    if (r.status === 429)
      throw issue("rate_limited", { retryAfterMs: parseRetryAfter(r) });
    if (r.status === 401) throw issue("reconnect");
    if (r.status === 404) throw issue("missing");
    if (r.status === 403) {
      let body = "";
      try {
        body = (await r.text()).slice(0, 2000);
      } catch {}
      if (/NO_MAIL_ACCOUNT|MAIL_NOT_ENABLED|INVALID_ACCOUNT|mail.*disabled/i.test(body))
        throw issue("no_mail");
      if (/OAUTH_SCOPE_MISMATCH|permission|denied|scope/i.test(body))
        throw issue("denied");
      throw issue("reconnect");
    }
    throw issue("network");
  }
  const chunks = [];
  let n = 0;
  for await (const chunk of r.body) {
    if (signal?.aborted) throw issue("cancelled");
    n += chunk.length;
    if (n > 4200000) throw issue("large");
    chunks.push(chunk);
  }
  const json = JSON.parse(
    Buffer.concat(chunks).toString(),
    (key, value, ctx) =>
      typeof value === "number" && !Number.isSafeInteger(value) && ctx?.source
        ? ctx.source
        : value,
  );
  if (Number(json.status?.code) !== 200) {
    const info = [json.data?.errorCode, json.status?.description]
      .filter(Boolean)
      .join(" ");
    if (/NO_MAIL_ACCOUNT|MAIL_NOT_ENABLED|INVALID_ACCOUNT/i.test(info))
      throw issue("no_mail");
    if (/RATE_LIMIT|TOO_MANY_REQUESTS|THROTTLED/i.test(info))
      throw issue("rate_limited", { retryAfterMs: parseRetryAfter(r) });
    throw issue("network");
  }
  return json.data;
}
async function profile(token, expected, request) {
  const rows = await read("", token, request);
  if (!Array.isArray(rows) || rows.length === 0) throw issue("no_mail");
  const account = rows.find((a) =>
    [
      a.primaryEmailAddress,
      a.mailboxAddress,
      ...(a.emailAddress || []).map((x) => x.mailId),
    ].some((s) => s && s.toLowerCase() === expected),
  );
  if (!account || !/^\d+$/.test(account.accountId)) throw issue("mismatch");
  return { accountId: String(account.accountId), email: expected };
}
async function page(
  account,
  token,
  until,
  cursor,
  request = fetch,
  active = () => true,
) {
  if (!/^\d+$/.test(account.accountId)) throw issue("reconnect");
  const from = (account.last || until - 90 * 86400000) - 600000;
  const base = "/" + account.accountId + "/messages/";
  const start = Number(cursor || 1);
  const list = await read(
    base +
      "view?" +
      new URLSearchParams({
        start,
        limit: 100,
        sortBy: "date",
        sortorder: "false",
        threadedMails: "false",
        includesent: "false",
      }),
    token,
    request,
  );
  const bills = [];
  let skipped = 0,
    done = false;
  const eligible = [];
  for (const item of list || []) {
    if (!active()) throw issue("cancelled");
    if (Number(item.receivedTime) < from) {
      done = true;
      break;
    }
    if (
      Number(item.receivedTime) >= until ||
      !receiptSubject.test(item.subject || "")
    )
      continue;
    if (!/^\d+$/.test(item.messageId) || Number(item.size) > 3000000) {
      skipped++;
      continue;
    }
    eligible.push(item);
  }
  const outcomes = await runPool(
    eligible,
    4,
    async (item, _, signal) => {
      try {
        const raw = await read(
          base + item.messageId + "/originalmessage",
          token,
          request,
          signal,
        );
        if (!raw?.content) return { skipped: true };
        const record = await bill(Buffer.from(raw.content), account.email);
        return { item: record };
      } catch (e) {
        if (["missing", "large"].includes(e.code)) return { skipped: true };
        throw e;
      }
    },
    { active },
  );
  for (const entry of outcomes) {
    if (entry?.skipped) skipped++;
    else if (entry?.item) bills.push(entry.item);
  }
  return {
    bills,
    skipped,
    cursor: !done && list?.length === 100 ? String(start + 100) : null,
  };
}
module.exports = { client, profile, page };

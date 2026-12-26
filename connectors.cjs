const { ImapFlow } = require("imapflow");
const { bill, receiptSubject, id } = require("./discovery.cjs");
const { failure } = require("./identity.cjs");
const hosts = {
  Gmail: "imap.gmail.com",
  iCloud: "imap.mail.me.com",
  Yahoo: "imap.mail.yahoo.com",
  Fastmail: "imap.fastmail.com",
  AOL: "imap.aol.com",
  Zoho: "imap.zoho.com",
};
const clouds = {
  GitHub: ["https://api.github.com/user/repos?per_page=100&sort=updated", null],
  Supabase: ["https://api.supabase.com/v1/projects", null],
  Vercel: ["https://api.vercel.com/v9/projects?limit=100", "projects"],
  Netlify: ["https://api.netlify.com/api/v1/sites?per_page=100", null],
  OpenAI: ["https://api.openai.com/v1/organization/projects?limit=100", "data"],
  Cloudflare: [
    "https://api.cloudflare.com/client/v4/zones?per_page=50",
    "result",
  ],
};
async function read(url, token) {
  const r = await fetch(url, {
    headers: { Authorization: "Bearer " + token, "User-Agent": "StackAtlas" },
    redirect: "error",
    signal: AbortSignal.timeout(25000),
  });
  if (!r.ok)
    throw failure(
      r.status === 401 || r.status === 403
        ? "denied"
        : r.status === 429
          ? "rate_limited"
          : "network",
    );
  return r;
}
async function cloud({ source, token, email }) {
  if (!Object.hasOwn(clouds, source)) throw Error();
  const cleanEmail = String(email || "").trim().toLowerCase();
  const [url, key] = clouds[source],
    body = await (await read(url, token)).json(),
    rows = key ? body[key] : body;
  const projects = rows.map((row) => ({
    id: id(source, row.id),
    name: row.full_name || row.name,
    email: cleanEmail,
    links: [{ name: source, ...(cleanEmail ? { account: cleanEmail } : {}) }],
    sources: [source],
  }));
  return { projects, email: cleanEmail, skipped: 0 };
}
async function imap({ source, email, token }) {
  if (!Object.hasOwn(hosts, source)) throw Error();
  const pass =
    source === "Gmail" ? String(token || "").replace(/\s+/g, "") : token;
  const client = new ImapFlow({
    host: hosts[source],
    port: 993,
    secure: true,
    auth: { user: email, pass },
    logger: false,
    disableAutoIdle: true,
    socketTimeout: 30000,
    connectionTimeout: 18000,
  });
  client.on("error", () => {});
  const bills = [],
    uids = [];
  let skipped = 0;
  try {
    await client.connect();
    let box;
    if (source === "Gmail") {
      try {
        box = await client.mailboxOpen("[Gmail]/All Mail", { readOnly: true });
      } catch {
        box = await client.mailboxOpen("INBOX", { readOnly: true });
      }
    } else {
      box = await client.mailboxOpen("INBOX", { readOnly: true });
    }
    if (box.exists) {
      for await (const m of client.fetch(Math.max(1, box.exists - 999) + ":*", {
        envelope: true,
        size: true,
        uid: true,
      })) {
        if (receiptSubject.test(m.envelope?.subject || "")) {
          if (m.size > 2000000) skipped++;
          else uids.push(m.uid);
        }
      }
      if (uids.length)
        for await (const m of client.fetch(
          uids.slice(-100),
          { source: true },
          { uid: true },
        )) {
          try {
            const b = await bill(m.source, email);
            if (b) bills.push(b);
          } catch {
            skipped++;
          }
        }
    }
    return { bills, skipped: skipped + Math.max(0, uids.length - 100) };
  } finally {
    client.close();
  }
}
module.exports = { hosts, clouds, cloud, imap };

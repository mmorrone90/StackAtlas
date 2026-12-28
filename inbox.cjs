const { bill, receiptSubject, id } = require("./discovery.cjs");
const {
  get,
  exchange,
  signIn,
  googleBase,
  graph,
  failure,
  classifyHttpError,
} = require("./identity.cjs");
const fs = require("node:fs");
const path = require("node:path");
const { createAtomicWriter, runPool } = require("./storage.cjs");
const HOUR = 3600000;
function vault(dir, storage, platform = process.platform, filename = "accounts.bin") {
  const file = path.join(dir, filename);
  const writer = createAtomicWriter(file);
  let lastSerialized = null;
  function available() {
    return (
      storage.isEncryptionAvailable() &&
      (platform !== "linux" ||
        !["basic_text", "unknown"].includes(
          storage.getSelectedStorageBackend(),
        ))
    );
  }
  return {
    available,
    load() {
      if (!fs.existsSync(file)) {
        lastSerialized = "[]";
        return [];
      }
      if (!available()) throw failure("locked");
      const rows = JSON.parse(storage.decryptString(fs.readFileSync(file)));
      lastSerialized = JSON.stringify(rows);
      return rows;
    },
    save(rows) {
      if (!rows.length) {
        if (lastSerialized === "[]") return;
        lastSerialized = "[]";
        return writer.remove();
      }
      if (!available()) throw failure("locked");
      const serialized = JSON.stringify(rows);
      if (serialized === lastSerialized) return;
      const bytes = storage.encryptString(serialized);
      lastSerialized = serialized;
      return writer.write(bytes);
    },
    flush: writer.flush,
    hasPending: writer.hasPending,
  };
}
function nextURL(account, until) {
  const from = (account.last || until - 24 * 90 * HOUR) - 600000;
  if (account.source === "Google") {
    const terms =
      "welcome account verify confirm trial signups benvenuto bienvenue prova credits recharge cancelled canceled invoice receipt payment subscription renewal billing fattura pagamento rechnung facture recibo ricevuta rinnovo abonnement abbonamento kündigung suscripción fatura factuur charged"
        .split(" ")
        .map((s) => "subject:" + s)
        .join(" ");
    return (
      googleBase +
      "/messages?" +
      new URLSearchParams({
        maxResults: "50",
        q:
          "after:" +
          Math.floor(from / 1000) +
          " before:" +
          Math.ceil(until / 1000) +
          " {" +
          terms +
          "}",
      })
    );
  }
  return (
    graph +
    "/messages?" +
    new URLSearchParams({
      $top: "100",
      $select: "id,subject",
      $filter:
        "receivedDateTime ge " +
        new Date(from).toISOString() +
        " and receivedDateTime lt " +
        new Date(until).toISOString(),
    })
  );
}
async function page(
  account,
  token,
  until,
  cursor,
  request = fetch,
  active = () => true,
) {
  if (account.source === "Zoho Europe")
    return require("./zoho.cjs").page(
      account,
      token,
      until,
      cursor,
      request,
      active,
    );
  const google = account.source === "Google";
  const base = (google ? googleBase : graph) + "/messages";
  const initial = nextURL(account, until);
  const url = cursor
    ? google
      ? initial + "&pageToken=" + encodeURIComponent(cursor)
      : cursor
    : initial;
  const u = new URL(url);
  if (
    u.origin !== new URL(base).origin ||
    u.pathname !== new URL(base).pathname ||
    u.username ||
    u.password
  )
    throw failure("cursor");
  let r;
  try {
    r = await (await get(url, token, request)).json();
  } catch (e) {
    if (cursor && e.code !== "reconnect") throw failure("cursor");
    throw e;
  }
  const bills = [];
  let skipped = 0;
  const eligible = [];
  for (const msg of google ? r.messages || [] : r.value || []) {
    if (!active()) throw failure("cancelled");
    if (!google && !receiptSubject.test(msg.subject || "")) continue;
    eligible.push(msg);
  }
  const outcomes = await runPool(
    eligible,
    google ? 6 : 4,
    async (msg, _, signal) => {
      const target =
        base +
        "/" +
        encodeURIComponent(msg.id) +
        (google ? "?format=raw" : "/$value");
      const res = await request(target, {
        headers: { Authorization: "Bearer " + token },
        redirect: "error",
        signal: AbortSignal.any([signal, AbortSignal.timeout(20000)]),
      });
      if (res.status === 404) return { skipped: true };
      if (!res.ok) throw await classifyHttpError(res);
      const chunks = [];
      let size = 0;
      for await (const chunk of res.body) {
        if (signal.aborted || !active()) throw failure("cancelled");
        size += chunk.length;
        if (size > 3000000) break;
        chunks.push(chunk);
      }
      if (size > 3000000) return { skipped: true };
      try {
        const raw = Buffer.concat(chunks);
        const item = await bill(
          google ? Buffer.from(JSON.parse(raw).raw, "base64url") : raw,
          account.email,
        );
        return { item };
      } catch {
        return { skipped: true };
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
    cursor: (google ? r.nextPageToken : r["@odata.nextLink"]) || null,
  };
}
function isImapAuthError(e) {
  return Boolean(
    e?.authenticationFailed ||
      /auth|invalid credentials|login|password|application-specific/i.test(
        String(e?.responseText || e?.message || ""),
      ),
  );
}
function manager({
  store,
  clients,
  open,
  deliver,
  notify,
  imap: imapFn = require("./connectors.cjs").imap,
  request = fetch,
  now = Date.now,
}) {
  const { hosts } = require("./connectors.cjs");
  let rows = [],
    locked = false,
    login = null;
  const running = new Set();
  try {
    rows = store.load();
  } catch {
    locked = true;
  }
  function status() {
    return {
      secure: !locked && store.available(),
      enabled: Object.keys(clients),
      connecting: !!login,
      accounts: rows.map(
        ({
          id,
          email,
          source,
          kind,
          last,
          lastFound,
          paused,
          issue,
          retryAfter,
          skipped,
          until,
        }) => ({
          id,
          email,
          source,
          kind: kind || "oauth",
          last,
          lastFound,
          paused,
          issue,
          retryAfter,
          skipped,
          more: !!until,
          running: running.has(id),
        }),
      ),
    };
  }
  function publish() {
    notify(status());
  }
  function write(next) {
    store.save(next);
    rows = next;
    publish();
  }
  function connect(source, expected = "") {
    if (!status().secure) throw failure("locked");
    if (login) throw failure("busy");
    if (!Object.hasOwn(clients, source)) throw failure("unavailable");
    const ctrl = (login = new AbortController());
    publish();
    return signIn(clients[source], open, request, ctrl.signal, expected)
      .then(({ email, refresh, access, accountId }) => {
        if (expected && email !== expected) throw failure("mismatch");
        if (ctrl.signal.aborted) throw failure("cancelled");
        const key = id(source, email);
        const old = rows.find((a) => a.id === key);
        if (running.has(key)) throw failure("busy");
        const entry = {
          id: key,
          accountId,
          email,
          source,
          kind: "oauth",
          refresh,
          last: old?.last || 0,
          ...(old?.lastFound !== undefined ? { lastFound: old.lastFound } : {}),
          issue: null,
          skipped: 0,
          paused: false,
        };
        write([...rows.filter((a) => a.id !== key), entry]);
        void sync(key, access);
        return { email };
      })
      .finally(() => {
        login = null;
        publish();
      });
  }
  async function connectImap({ source, email, token }) {
    if (!status().secure) throw failure("locked");
    if (!Object.hasOwn(hosts, source)) throw failure("unavailable");
    const cleanEmail = String(email || "").trim().toLowerCase();
    const pass =
      source === "Gmail"
        ? String(token || "").replace(/\s+/g, "")
        : String(token || "");
    if (!cleanEmail || !pass) throw failure("denied");
    const key = id(source, cleanEmail);
    if (running.has(key)) throw failure("busy");
    running.add(key);
    publish();
    let res;
    try {
      res = await imapFn({ source, email: cleanEmail, token: pass });
    } catch (e) {
      running.delete(key);
      publish();
      throw failure(isImapAuthError(e) ? "denied" : "retry");
    }
    try {
      if (res?.bills?.length) deliver(res.bills);
      const entry = {
        id: key,
        email: cleanEmail,
        source,
        kind: "imap",
        pass,
        last: now(),
        lastFound: res?.bills?.length || 0,
        issue: null,
        skipped: res?.skipped || 0,
        paused: false,
      };
      write([...rows.filter((a) => a.id !== key), entry]);
      return {
        email: cleanEmail,
        count: res?.bills?.length || 0,
        skipped: res?.skipped || 0,
      };
    } finally {
      running.delete(key);
      publish();
    }
  }
  async function sync(key, access) {
    const a = rows.find((a) => a.id === key);
    if (!a || a.paused || running.has(key) || locked) return;
    const active = () => rows.includes(a) && !a.paused;
    running.add(key);
    publish();
    try {
      if (a.kind === "imap") {
        const res = await imapFn({
          source: a.source,
          email: a.email,
          token: a.pass,
        });
        if (!active()) return;
        if (res?.bills?.length) deliver(res.bills);
        a.last = now();
        a.lastFound = res?.bills?.length || 0;
        a.skipped = res?.skipped || 0;
        a.issue = null;
        delete a.retryAfter;
        store.save(rows);
        return;
      }
      if (!clients[a.source]) throw failure("reconnect");
      if (!access) {
        const data = await exchange(
          clients[a.source],
          { grant_type: "refresh_token", refresh_token: a.refresh },
          request,
        );
        if (!active()) return;
        if (data.refresh_token) {
          a.refresh = data.refresh_token;
          store.save(rows);
        }
        access = data.access_token;
      }
      if (!a.until) {
        a.until = now();
        a.skipped = 0;
        a.passFound = 0;
      }
      for (let index = 0; index < 10 && active(); index++) {
        const result = await page(
          a,
          access,
          a.until,
          a.cursor,
          request,
          active,
        );
        if (!active()) return;
        if (result.bills.length) {
          deliver(result.bills);
          a.passFound = (a.passFound || 0) + result.bills.length;
        }
        a.issue = null;
        delete a.retryAfter;
        a.skipped += result.skipped;
        a.cursor = result.cursor;
        if (!a.cursor) {
          a.last = a.until;
          a.lastFound = a.passFound || 0;
          delete a.until;
          delete a.passFound;
        }
        store.save(rows);
        if (!a.cursor) break;
      }
    } catch (e) {
      if (active()) {
        a.issue =
          a.kind === "imap"
            ? isImapAuthError(e)
              ? "reconnect"
              : "retry"
            : e.code === "reconnect"
              ? "reconnect"
              : e.code === "denied"
                ? "denied"
                : e.code === "no_mail"
                  ? "no_mail"
                  : e.code === "rate_limited"
                    ? "rate_limited"
                    : "retry";
        if (e.code === "rate_limited")
          a.retryAfter = now() + (e.retryAfterMs || 15 * 60 * 1000);
        if (e.code === "cursor") {
          delete a.cursor;
          delete a.until;
          delete a.passFound;
        }
        try {
          store.save(rows);
        } catch {
          a.issue = "storage";
        }
      }
    } finally {
      running.delete(key);
      publish();
    }
  }
  function change({ action, key }) {
    if (action === "cancel") {
      login?.abort();
      return;
    }
    if (action === "clear") {
      login?.abort();
      write([]);
      locked = false;
      publish();
      return;
    }
    if (locked) throw failure("locked");
    if (action === "sync") return sync(key);
    if (action === "rescan") {
      const a = rows.find((item) => item.id === key);
      if (!a) return;
      a.last = 0;
      delete a.cursor;
      delete a.until;
      delete a.passFound;
      a.issue = null;
      delete a.retryAfter;
      store.save(rows);
      publish();
      return sync(key);
    }
    if (action === "syncAll") {
      return Promise.all(
        rows
          .filter(
            (a) =>
              !a.paused &&
              !running.has(a.id) &&
              !["reconnect", "denied", "no_mail"].includes(a.issue),
          )
          .map((a) => sync(a.id)),
      );
    }
    if (action === "disconnect") write(rows.filter((a) => a.id !== key));
    if (action === "pause") {
      write(rows.map((a) => (a.id === key ? { ...a, paused: !a.paused } : a)));
      if (!rows.find((a) => a.id === key)?.paused) void sync(key);
    }
  }
  function tick() {
    for (const a of rows)
      if (
        !a.paused &&
        !["reconnect", "denied", "no_mail"].includes(a.issue) &&
        (!a.retryAfter || now() >= a.retryAfter) &&
        (a.until || !a.last || now() - a.last >= HOUR)
      )
        void sync(a.id);
  }
  return { status, change, connect, connectImap, tick };
}
module.exports = { vault, manager, page };

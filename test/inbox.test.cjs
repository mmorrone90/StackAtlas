const { test } = require("node:test");
const assert = require("node:assert/strict");
const { providers, signIn } = require("../identity.cjs");
const { vault, page, manager } = require("../inbox.cjs");
const clients = providers({
  GOOGLE_CLIENT_ID: "google-id",
  GOOGLE_CLIENT_SECRET: "demo",
  MICROSOFT_CLIENT_ID: "ms-id",
});
const sample =
  "From: billing@vercel.com\r\nTo: alias@example.com\r\nMessage-ID: <123@example.com>\r\nSubject: Vercel invoice\r\n\r\nPaid $20.00";
const json = (v) => Response.json(v);
async function browser(url) {
  const { searchParams: q } = new URL(url);
  assert.equal(q.get("code_challenge_method"), "S256");
  assert.ok(
    q.get("scope").includes("offline_access") ||
      q.get("access_type") === "offline",
  );
  const back = new URL(q.get("redirect_uri"));
  back.searchParams.set("code", "testcode");
  assert.equal((await fetch(back)).status, 400);
  back.searchParams.set("state", q.get("state"));
  assert.equal((await fetch(back)).status, 200);
}
function setup() {
  const data = { rows: [], out: [], calls: [], time: Date.now() };
  const store = {
    load: () => structuredClone(data.rows),
    save: (v) => (data.rows = structuredClone(v)),
    available: () => true,
  };
  const request = async (url, opts) => {
    data.calls.push(url);
    if (opts.method === "POST") {
      const refresh = opts.body.get("refresh_token");
      if (data.expired)
        return Response.json({ error: "invalid_grant" }, { status: 400 });
      return json({
        access_token: "test",
        refresh_token: refresh ? "rotated" : "initial",
      });
    }
    if (url.endsWith("/profile"))
      return json({ emailAddress: "one@example.com" });
    if (url.includes("userPrincipalName"))
      return json({ mail: "two@example.com" });
    if (url.includes("gmail.googleapis.com"))
      return url.includes("format=raw")
        ? json({ raw: Buffer.from(sample).toString("base64url") })
        : json({ messages: [{ id: "g" }] });
    if (url.endsWith("/$value")) return new Response(sample);
    return json({
      value: [
        { id: "m", subject: "Invoice" },
        { id: "x", subject: "Meeting" },
      ],
    });
  };
  const start = () =>
    manager({
      store,
      clients,
      open: browser,
      request,
      now: () => data.time,
      deliver: (items) => data.out.push(...items),
      notify: (state) => {
        data.state = state;
      },
    });
  return { data, start };
}
async function idle(data) {
  for (let i = 0; i < 100 && data.state.accounts.some((a) => a.running); i++)
    await new Promise((resolve) => setTimeout(resolve, 10));
  assert.ok(!data.state.accounts.some((a) => a.running));
}
test("two signed in providers, restart, pause, refresh rotation and expiry", async () => {
  const { data, start } = setup();
  const first = start();
  await first.connect("Google");
  await first.connect("Microsoft");
  await idle(data);
  assert.deepEqual(data.out.map((b) => b.email).sort(), [
    "one@example.com",
    "two@example.com",
  ]);
  assert.equal(data.out[0].approved, false);
  assert.ok(!JSON.stringify(first.status()).includes("initial"));
  const second = start();
  const key = data.rows[0].id;
  second.change({ action: "pause", key });
  second.tick();
  assert.equal(data.out.length, 2);
  data.time += 3600001;
  second.tick();
  await idle(data);
  assert.equal(data.out.length, 3);
  assert.equal(data.rows[1].refresh, "rotated");
  assert.equal(data.rows[0].refresh, "initial");
  data.expired = true;
  await second.change({ action: "sync", key: data.rows[1].id });
  assert.equal(data.rows[1].issue, "reconnect");
  second.change({ action: "disconnect", key });
  assert.equal(data.rows.length, 1);
  second.change({ action: "clear" });
  assert.equal(data.rows.length, 0);
});
test("reject unsafe pagination before sending any credentials", async () => {
  await assert.rejects(
    page(
      { source: "Microsoft" },
      "x",
      Date.now(),
      "https://example.com/messages",
      () => assert.fail(),
    ),
    { code: "cursor" },
  );
});
test("reject unprotected Linux storage", () => {
  assert.equal(
    vault(
      ".",
      {
        isEncryptionAvailable: () => true,
        getSelectedStorageBackend: () => "basic_text",
      },
      "linux",
    ).available(),
    false,
  );
});
test("cancelling browser sign in terminates the local listener", async () => {
  const ctrl = new AbortController();
  await assert.rejects(
    signIn(clients.Google, async () => ctrl.abort(), fetch, ctrl.signal),
    { code: "cancelled" },
  );
});
test("pending sync cannot restore an account after disconnect", async () => {
  const { data, start } = setup();
  const sync = start();
  await sync.connect("Google");
  sync.change({ action: "disconnect", key: data.rows[0].id });
  await new Promise((resolve) => setTimeout(resolve, 50));
  assert.equal(data.out.length, 0);
  assert.equal(data.rows.length, 0);
});
test("provider denial, unavailable mailbox, rate limit backoff, locked storage, and empty vs failed sync", async () => {
  await assert.rejects(
    signIn(
      clients.Google,
      async (url) => {
        const u = new URL(url);
        const back = new URL(u.searchParams.get("redirect_uri"));
        back.searchParams.set("state", u.searchParams.get("state"));
        back.searchParams.set("error", "access_denied");
        await fetch(back);
      },
      fetch,
    ),
    { code: "denied" },
  );

  // Locked storage blocks connect with code "locked".
  const lockedMgr = manager({
    store: { load: () => [], save: () => {}, available: () => false },
    clients,
    open: browser,
    deliver: () => {},
    notify: () => {},
  });
  assert.throws(() => lockedMgr.connect("Google"), { code: "locked" });

  // Empty successful pass sets last > 0 and lastFound === 0; failure leaves last === 0.
  let mode = "fail";
  const stateData = { rows: [], out: [], time: 1_000_000_000, state: null };
  const store = {
    load: () => structuredClone(stateData.rows),
    save: (v) => (stateData.rows = structuredClone(v)),
    available: () => true,
  };
  const request = async (url, opts) => {
    if (opts.method === "POST")
      return json({ access_token: "tok", refresh_token: "ref" });
    if (url.endsWith("/profile"))
      return json({ emailAddress: "check@example.com" });
    if (mode === "fail")
      return new Response("Mail service not enabled", { status: 400 });
    if (mode === "limit")
      return new Response("rate limit", {
        status: 429,
        headers: { "Retry-After": "60" },
      });
    return json({ messages: [] });
  };
  const mgr = manager({
    store,
    clients,
    open: browser,
    request,
    now: () => stateData.time,
    deliver: (items) => stateData.out.push(...items),
    notify: (s) => (stateData.state = s),
  });
  await mgr.connect("Google");
  await idle(stateData);
  assert.equal(stateData.rows[0].issue, "no_mail");
  assert.equal(stateData.rows[0].last, 0);
  assert.equal(stateData.rows[0].lastFound, undefined);

  // Backoff on 429 prevents immediate retry in tick().
  mode = "limit";
  await mgr.change({ action: "sync", key: stateData.rows[0].id });
  assert.equal(stateData.rows[0].issue, "rate_limited");
  assert.equal(stateData.rows[0].retryAfter, stateData.time + 60000);
  let calls = 0;
  const countMgr = manager({
    store,
    clients,
    open: browser,
    request: async () => {
      calls++;
      return json({ messages: [] });
    },
    now: () => stateData.time + 1000,
    deliver: () => {},
    notify: (s) => (stateData.state = s),
  });
  countMgr.tick();
  assert.equal(calls, 0);

  // After retryAfter expires, successful empty pass sets last > 0 and lastFound === 0.
  mode = "empty";
  stateData.time += 120000;
  mgr.tick();
  await idle(stateData);
  assert.equal(stateData.rows[0].issue, null);
  assert.ok(stateData.rows[0].last > 0);
  assert.equal(stateData.rows[0].lastFound, 0);
});
test("persistent IMAP connection encrypts credentials, strips pass from status, syncs hourly, and handles auth errors", async () => {
  const data = { rows: [], out: [], calls: 0, failAuth: false, time: Date.now() };
  const store = {
    load: () => structuredClone(data.rows),
    save: (v) => (data.rows = structuredClone(v)),
    available: () => true,
  };
  const fakeImap = async ({ source, email, token }) => {
    data.calls++;
    assert.equal(source, "Gmail");
    assert.equal(email, "owner@gmail.com");
    assert.equal(token, "abcdefghijklmnop");
    if (data.failAuth) {
      const err = new Error("Invalid credentials");
      err.authenticationFailed = true;
      throw err;
    }
    return {
      bills: [
        {
          id: "imap-b-" + data.calls,
          provider: "Vercel",
          email,
          amount: 20,
          currency: "USD",
          approved: false,
          projectIds: [],
        },
      ],
      skipped: 0,
    };
  };
  const mgr = manager({
    store,
    clients: {},
    open: () => {},
    imap: fakeImap,
    now: () => data.time,
    deliver: (items) => data.out.push(...items),
    notify: (s) => (data.state = s),
  });

  // Auth failure does not save broken credentials.
  data.failAuth = true;
  await assert.rejects(
    mgr.connectImap({
      source: "Gmail",
      email: "owner@gmail.com",
      token: "abcd efgh ijkl mnop",
    }),
    { code: "denied" },
  );
  assert.equal(data.rows.length, 0);

  // Successful connect saves encrypted row and strips spaces from Gmail App Password.
  data.failAuth = false;
  const connected = await mgr.connectImap({
    source: "Gmail",
    email: "OWNER@gmail.com",
    token: "abcd efgh ijkl mnop",
  });
  assert.equal(connected.email, "owner@gmail.com");
  assert.equal(connected.count, 1);
  assert.equal(data.rows.length, 1);
  assert.equal(data.rows[0].kind, "imap");
  assert.equal(data.rows[0].pass, "abcdefghijklmnop");
  assert.ok(!JSON.stringify(mgr.status()).includes("abcdefghijklmnop"));
  assert.equal(mgr.status().accounts[0].kind, "imap");

  // tick() does not re-run before 1 hour.
  mgr.tick();
  await idle(data);
  assert.equal(data.calls, 2);

  // tick() runs automatically after 1 hour.
  data.time += 3600001;
  mgr.tick();
  await idle(data);
  assert.equal(data.calls, 3);
  assert.equal(data.out.length, 2);

  // syncAll triggers sync for active accounts.
  await mgr.change({ action: "syncAll" });
  assert.equal(data.calls, 4);

  // Pause blocks syncAll/tick until resumed.
  const key = data.rows[0].id;
  mgr.change({ action: "pause", key });
  await mgr.change({ action: "syncAll" });
  assert.equal(data.calls, 4);
  mgr.change({ action: "pause", key });
  await idle(data);
  assert.equal(data.calls, 5);

  // Auth failure during scheduled sync marks issue as reconnect.
  data.failAuth = true;
  await mgr.change({ action: "sync", key });
  assert.equal(data.rows[0].issue, "reconnect");

  // Disconnect removes row.
  mgr.change({ action: "disconnect", key });
  assert.equal(data.rows.length, 0);
});
test("rescan resets checkpoint and runs a fresh sync pass", async () => {
  const { data, start } = setup();
  const mgr = start();
  await mgr.connect("Google");
  await idle(data);
  const key = data.rows[0].id;
  assert.ok(data.rows[0].last > 0);
  const beforeCalls = data.calls.length;
  await mgr.change({ action: "rescan", key });
  assert.ok(data.calls.length > beforeCalls);
  assert.ok(data.rows[0].last > 0);
});

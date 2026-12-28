const { test } = require("node:test");
const assert = require("node:assert/strict");
const { serviceManager } = require("../services.cjs");
const { failure } = require("../identity.cjs");

function createStore() {
  const data = { rows: [], delivered: [], state: null, time: Date.now() };
  const store = {
    load: () => structuredClone(data.rows),
    save: (v) => (data.rows = structuredClone(v)),
    available: () => true,
  };
  return { data, store };
}

async function idle(data) {
  for (let i = 0; i < 100 && data.state?.accounts.some((a) => a.running); i++)
    await new Promise((resolve) => setTimeout(resolve, 10));
  assert.ok(!data.state?.accounts.some((a) => a.running));
}

test("connectToken validates before saving, strips secrets from status, and supports sync/syncAll/pause/disconnect", async () => {
  const { data, store } = createStore();
  let calls = 0;
  let mode = "fail";
  const mgr = serviceManager({
    store,
    deliver: async (res, source, email) => {
      data.delivered.push({ res, source, email });
    },
    notify: (s) => (data.state = s),
    now: () => data.time,
    cloudFn: async ({ source, token, email }) => {
      calls++;
      if (mode === "fail") throw failure("denied");
      return {
        projects: [{ id: "p1", name: "app", email, links: [{ name: source }] }],
        email,
        skipped: 0,
      };
    },
  });

  await assert.rejects(
    mgr.connectToken({
      source: "Cloudflare",
      email: "ops@example.com",
      token: "cf-bad-token",
    }),
    { code: "denied" },
  );
  assert.equal(data.rows.length, 0);

  mode = "ok";
  const res = await mgr.connectToken({
    source: "Cloudflare",
    email: "OPS@example.com",
    token: "cf-super-secret",
  });
  assert.equal(res.projects.length, 1);
  assert.equal(data.rows.length, 1);
  assert.equal(data.rows[0].token, "cf-super-secret");
  assert.ok(!JSON.stringify(mgr.status()).includes("cf-super-secret"));
  assert.equal(mgr.status().accounts[0].lastCount, 1);

  // Too soon for hourly tick().
  mgr.tick();
  await idle(data);
  assert.equal(calls, 2);

  // After 1 hour, tick() syncs automatically.
  data.time += 3600001;
  mgr.tick();
  await idle(data);
  assert.equal(calls, 3);

  // Manual syncAll works and respects pause.
  const key = data.rows[0].id;
  await mgr.change({ action: "syncAll" });
  assert.equal(calls, 4);
  mgr.change({ action: "pause", key });
  await mgr.change({ action: "syncAll" });
  assert.equal(calls, 4);
  mgr.change({ action: "pause", key });
  await idle(data);
  assert.equal(calls, 5);

  mgr.change({ action: "disconnect", key });
  assert.equal(data.rows.length, 0);
  mgr.change({ action: "clear" });
  assert.equal(data.rows.length, 0);
});

test("OAuth connections rotate refresh tokens on 401 and mark reconnect when revoked", async () => {
  const { data, store } = createStore();
  let ghExpired = true;
  let refreshRevoked = false;
  let oauthCalls = 0;
  const mgr = serviceManager({
    store,
    deliver: async (res, source, email) => {
      data.delivered.push({ res, source, email });
    },
    notify: (s) => (data.state = s),
    now: () => data.time,
    githubClientId: () => "gh-public-id",
    cloudOAuthProviders: () => ({
      Vercel: {
        id: "vc-public-id",
        token: "https://api.vercel.com/login/oauth/token",
      },
    }),
    githubMod: {
      importRepos: async (token) => {
        if (ghExpired && (token === "gh-old" || refreshRevoked))
          throw failure("denied");
        assert.equal(token, "gh-new");
        return {
          projects: [{ id: "gh1", name: "owner/repo", email: "dev@example.com", links: [{ name: "GitHub" }] }],
          email: "dev@example.com",
          skipped: 0,
          needsInstall: false,
        };
      },
      refreshDeviceToken: async (clientId, refreshToken) => {
        assert.equal(clientId, "gh-public-id");
        assert.equal(refreshToken, refreshRevoked ? "gh-ref-2" : "gh-ref-1");
        if (refreshRevoked) throw failure("reconnect");
        return { accessToken: "gh-new", refreshToken: "gh-ref-2" };
      },
    },
    cloudOAuthMod: {
      fetchOAuthProjects: async (source, token) => {
        oauthCalls++;
        if (token === "vc-old") throw failure("denied");
        return {
          projects: [{ id: "vc1", name: "web", email: "vc@example.com", links: [{ name: source }] }],
          email: "vc@example.com",
          skipped: 0,
        };
      },
      refreshGrant: async (provider, refreshToken) => {
        assert.equal(provider.id, "vc-public-id");
        assert.equal(refreshToken, "vc-ref-1");
        return { accessToken: "vc-new", refreshToken: "vc-ref-2" };
      },
    },
  });

  mgr.saveOAuthConnection({
    source: "GitHub",
    authType: "github_device",
    token: "gh-old",
    refresh: "gh-ref-1",
    result: { projects: [], email: "dev@example.com", skipped: 0 },
  });
  mgr.saveOAuthConnection({
    source: "Vercel",
    authType: "oauth",
    token: "vc-old",
    refresh: "vc-ref-1",
    result: { projects: [], email: "vc@example.com", skipped: 0 },
  });
  assert.ok(!JSON.stringify(mgr.status()).includes("gh-old"));
  assert.ok(!JSON.stringify(mgr.status()).includes("vc-ref-1"));

  await mgr.change({ action: "syncAll" });
  const ghRow = data.rows.find((r) => r.source === "GitHub");
  const vcRow = data.rows.find((r) => r.source === "Vercel");
  assert.equal(ghRow.token, "gh-new");
  assert.equal(ghRow.refresh, "gh-ref-2");
  assert.equal(ghRow.issue, null);
  assert.equal(vcRow.token, "vc-new");
  assert.equal(vcRow.refresh, "vc-ref-2");
  assert.equal(vcRow.issue, null);
  assert.equal(oauthCalls, 2);

  // Now simulate revoked refresh token.
  ghExpired = true;
  refreshRevoked = true;
  ghRow.token = "gh-old";
  await mgr.change({ action: "sync", key: ghRow.id });
  assert.equal(data.rows.find((r) => r.source === "GitHub").issue, "reconnect");
});

test("saveFolderConnection syncs hourly, via syncAll, and marks moved folders missing", async () => {
  const { data, store } = createStore();
  let exists = true;
  let scans = 0;
  const mgr = serviceManager({
    store,
    deliver: async (res, source, email) => {
      data.delivered.push({ res, source, email });
    },
    notify: (s) => (data.state = s),
    now: () => data.time,
    existsSync: () => exists,
    scanFn: async (folderPath) => {
      scans++;
      return {
        projects: [
          {
            id: "loc-" + scans,
            name: "my-app",
            email: "",
            links: [{ name: "Vercel" }],
          },
        ],
        skipped: 0,
      };
    },
  });

  mgr.saveFolderConnection({
    folderPath: "/Users/demo/Projects/Apps",
    result: { projects: [{ id: "init", name: "my-app", links: [] }], skipped: 0 },
  });
  assert.equal(data.rows.length, 1);
  assert.equal(mgr.status().accounts[0].authType, "folder");
  assert.equal(mgr.status().accounts[0].label, "Apps");

  // Too soon for hourly tick().
  mgr.tick();
  await idle(data);
  assert.equal(scans, 0);

  // After 1 hour, tick() rescans automatically.
  data.time += 3600001;
  mgr.tick();
  await idle(data);
  assert.equal(scans, 1);

  // syncAll triggers folder scan too.
  await mgr.change({ action: "syncAll" });
  assert.equal(scans, 2);

  // Missing folder sets issue: "missing" and is skipped by syncAll/tick.
  exists = false;
  await mgr.change({ action: "sync", key: data.rows[0].id });
  assert.equal(data.rows[0].issue, "missing");
  await mgr.change({ action: "syncAll" });
  data.time += 3600001;
  mgr.tick();
  await idle(data);
  assert.equal(scans, 2);
});

test("serviceManager checks folder existence asynchronously via fs.promises.access when existsSync is omitted", async () => {
  const fs = require("node:fs");
  const os = require("node:os");
  const path = require("node:path");
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "stackatlas-folder-"));
  const { data, store } = createStore();
  let scans = 0;
  try {
    const mgr = serviceManager({
      store,
      deliver: async () => {},
      notify: (s) => (data.state = s),
      now: () => data.time,
      scanFn: async () => {
        scans++;
        return { projects: [{ id: "p1", name: "app", links: [] }], skipped: 0 };
      },
    });
    mgr.saveFolderConnection({
      folderPath: folder,
      result: { projects: [], skipped: 0 },
    });
    const key = data.rows[0].id;
    await mgr.change({ action: "sync", key });
    assert.equal(scans, 1);
    assert.equal(data.rows[0].issue, null);

    fs.rmSync(folder, { recursive: true, force: true });
    await mgr.change({ action: "sync", key });
    assert.equal(scans, 1);
    assert.equal(data.rows[0].issue, "missing");
  } finally {
    fs.rmSync(folder, { recursive: true, force: true });
  }
});

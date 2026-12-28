const { test } = require("node:test");
const assert = require("node:assert/strict");
const github = require("../github.cjs");

test("startDeviceFlow validates github.com verification URI", async () => {
  const flow = await github.startDeviceFlow("client-123", async (url, opts) => {
    assert.equal(url, "https://github.com/login/device/code");
    assert.equal(opts.redirect, "error");
    return Response.json({
      device_code: "dev-1",
      user_code: "ABCD-EFGH",
      verification_uri: "https://github.com/login/device",
      interval: 5,
      expires_in: 900,
    });
  });
  assert.equal(flow.userCode, "ABCD-EFGH");
  assert.equal(flow.verificationUri, "https://github.com/login/device");

  await assert.rejects(
    github.startDeviceFlow("client-123", async () =>
      Response.json({
        device_code: "dev-1",
        user_code: "ABCD-EFGH",
        verification_uri: "https://evil.example/phish",
      }),
    ),
    { code: "network" },
  );
});

test("pollDeviceToken handles pending, slow_down, success, denial, and abort", async () => {
  const replies = [
    { error: "authorization_pending" },
    { error: "slow_down" },
    { access_token: "ghu_test_token" },
  ];
  const delays = [];
  const token = await github.pollDeviceToken(
    "client-123",
    "dev-1",
    5000,
    Date.now() + 60000,
    undefined,
    async (url, opts) => {
      assert.equal(url, "https://github.com/login/oauth/access_token");
      assert.equal(opts.redirect, "error");
      return Response.json(replies.shift());
    },
    async (ms) => delays.push(ms),
  );
  assert.equal(token, "ghu_test_token");
  assert.deepEqual(delays, [5000, 5000, 10000]);

  await assert.rejects(
    github.pollDeviceToken(
      "client-123",
      "dev-1",
      5000,
      Date.now() + 60000,
      undefined,
      async () => Response.json({ error: "access_denied" }),
      async () => {},
    ),
    { code: "denied" },
  );

  const ctrl = new AbortController();
  ctrl.abort();
  await assert.rejects(
    github.pollDeviceToken(
      "client-123",
      "dev-1",
      5000,
      Date.now() + 60000,
      ctrl.signal,
      async () => assert.fail("should not fetch after abort"),
      async () => {},
    ),
    { code: "cancelled" },
  );
});

test("importRepos merges installation private repos, scans .env.example names & subdirs, never reads .env, and omits token", async () => {
  const requested = [];
  const pkgJson = JSON.stringify({
    dependencies: { "@supabase/supabase-js": "^2", openai: "^4", stripe: "^15" },
  });
  const reqTxt = "openai>=1.0\nresend==2.0\n";
  const envExample = "POSTHOG_KEY=placeholder\n# comment\nCLOUDFLARE_API_TOKEN=xxxx\n";
  const frontendPkg = JSON.stringify({ dependencies: { "@clerk/nextjs": "^5" } });
  async function request(url, opts) {
    assert.equal(opts.redirect, "error");
    requested.push(url);
    if (url.endsWith("/user")) return Response.json({ email: "Dev@Example.com" });
    if (url.includes("/user/repos?"))
      return Response.json([
        { id: 1, name: "web-app", full_name: "acme/web-app", owner: { login: "acme" }, archived: false, pushed_at: "2026-12-20T00:00:00Z" },
        { id: 2, name: "old-app", full_name: "acme/old-app", owner: { login: "acme" }, archived: true },
      ]);
    if (url.includes("/user/installations?"))
      return Response.json({ installations: [{ id: 99 }] });
    if (url.includes("/user/installations/99/repositories?"))
      return Response.json({
        repositories: [
          { id: 3, name: "civilian", full_name: "acme/civilian", owner: { login: "acme" }, archived: false, private: true, pushed_at: "2026-12-25T00:00:00Z" },
        ],
      });
    if (url.endsWith("/repos/acme/web-app/contents"))
      return Response.json([
        { name: ".env", type: "file", size: 120 },
        { name: ".env.local", type: "file", size: 120 },
        { name: ".env.example", type: "file", size: 100 },
        { name: "vercel.json", type: "file", size: 80 },
        { name: "package.json", type: "file", size: 200 },
        { name: "requirements.txt", type: "file", size: 100 },
        { name: "frontend", type: "dir" },
        { name: "public", type: "dir" },
      ]);
    if (url.endsWith("/repos/acme/web-app/contents/public"))
      return Response.json([
        { name: "favicon.png", type: "file", size: 68 },
      ]);
    if (url.endsWith("/contents/public/favicon.png"))
      return Response.json({
        encoding: "base64",
        content: Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]).toString("base64"),
      });
    if (url.endsWith("/repos/acme/web-app/contents/frontend"))
      return Response.json([{ name: "package.json", type: "file", size: 100 }]);
    if (url.endsWith("/contents/frontend/package.json"))
      return Response.json({
        encoding: "base64",
        content: Buffer.from(frontendPkg).toString("base64"),
      });
    if (url.endsWith("/contents/.env.example"))
      return Response.json({
        encoding: "base64",
        content: Buffer.from(envExample).toString("base64"),
      });
    if (url.endsWith("/contents/package.json"))
      return Response.json({
        encoding: "base64",
        content: Buffer.from(pkgJson).toString("base64"),
      });
    if (url.endsWith("/contents/requirements.txt"))
      return Response.json({
        encoding: "base64",
        content: Buffer.from(reqTxt).toString("base64"),
      });
    if (url.endsWith("/repos/acme/civilian/contents"))
      return Response.json([{ name: "vercel.json", type: "file", size: 60 }]);
    return new Response("not found", { status: 404 });
  }
  const secretToken = "ghu_super_secret_token_value";
  const result = await github.importRepos(secretToken, {}, request);
  assert.equal(result.projects.length, 2);
  assert.equal(result.needsInstall, false);
  assert.equal(result.email, "dev@example.com");
  const civilian = result.projects.find((p) => p.name === "acme/civilian");
  assert.ok(civilian);
  assert.deepEqual(civilian.links.map((l) => l.name), ["GitHub", "Vercel"]);
  const webApp = result.projects.find((p) => p.name === "acme/web-app");
  const linkNames = webApp.links.map((l) => l.name);
  for (const expected of ["GitHub", "Vercel", "Supabase", "OpenAI", "Stripe", "Resend", "PostHog", "Cloudflare", "Clerk"])
    assert.ok(linkNames.includes(expected), `Missing detected service: ${expected}`);
  assert.ok(!requested.some((u) => /\/\.env($|\.local|\.prod)/.test(u)), "Must never fetch real .env files from GitHub");
  assert.ok(!JSON.stringify(result).includes("placeholder"));
  assert.ok(!JSON.stringify(result).includes(secretToken));
  assert.ok(
    webApp.icon?.startsWith("data:image/png;base64,"),
    "Expected synced GitHub repo icon",
  );

  // Verify needsInstall is true when user has 0 installations.
  const noInst = await github.importRepos(secretToken, {}, async (url) => {
    if (url.includes("/user/repos?")) return Response.json([]);
    if (url.includes("/user/installations?")) return Response.json({ installations: [] });
    return new Response("not found", { status: 404 });
  });
  assert.equal(noInst.needsInstall, true);
});

test("importRepos overlaps pre-scan and per-repo requests, reuses shared dir listings, and enforces concurrency cap", async () => {
  const delay = (ms) => new Promise((r) => setTimeout(r, ms));
  const pkgJson = Buffer.from(
    JSON.stringify({ dependencies: { "@supabase/supabase-js": "^2" } }),
  ).toString("base64");
  const reqTxt = Buffer.from("openai>=1.0\n").toString("base64");
  const envEx = Buffer.from("POSTHOG_KEY=placeholder\n").toString("base64");
  const appPkg = Buffer.from(
    JSON.stringify({ dependencies: { "@clerk/nextjs": "^5" } }),
  ).toString("base64");
  const pngIcon = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]).toString("base64");

  const makeMock = (repos) => {
    let inFlight = 0;
    let totalMaxInFlight = 0;
    let preScanInFlight = 0;
    let preScanMaxInFlight = 0;
    let scanInFlight = 0;
    let scanMaxInFlight = 0;
    const requestedUrls = [];

    const request = async (url) => {
      requestedUrls.push(url);
      const isScan = url.includes("/repos/");
      inFlight++;
      if (inFlight > totalMaxInFlight) totalMaxInFlight = inFlight;
      if (isScan) {
        scanInFlight++;
        if (scanInFlight > scanMaxInFlight) scanMaxInFlight = scanInFlight;
      } else {
        preScanInFlight++;
        if (preScanInFlight > preScanMaxInFlight) preScanMaxInFlight = preScanInFlight;
      }
      try {
        await delay(10);
        if (url.endsWith("/user")) return Response.json({ login: "acme" });
        if (url.endsWith("/user/emails"))
          return Response.json([{ email: "team@example.com", primary: true, verified: true }]);
        if (url.includes("/user/repos?")) return Response.json(repos.slice(0, 1));
        if (url.includes("/user/installations?"))
          return Response.json({ installations: [{ id: 10 }, { id: 20 }] });
        if (url.includes("/user/installations/10/repositories?"))
          return Response.json({ repositories: repos.slice(1, 3) });
        if (url.includes("/user/installations/20/repositories?"))
          return Response.json({ repositories: repos.slice(3) });
        if (/\/contents$/.test(url))
          return Response.json([
            { name: "package.json", type: "file", size: 120 },
            { name: "requirements.txt", type: "file", size: 80 },
            { name: ".env.example", type: "file", size: 60 },
            { name: "app", type: "dir" },
            { name: "public", type: "dir" },
            { name: "src", type: "dir" },
          ]);
        if (/\/contents\/package\.json$/.test(url))
          return Response.json({ encoding: "base64", content: pkgJson });
        if (/\/contents\/requirements\.txt$/.test(url))
          return Response.json({ encoding: "base64", content: reqTxt });
        if (/\/contents\/\.env\.example$/.test(url))
          return Response.json({ encoding: "base64", content: envEx });
        if (/\/contents\/app$/.test(url))
          return Response.json([{ name: "package.json", type: "file", size: 100 }]);
        if (/\/contents\/app\/package\.json$/.test(url))
          return Response.json({ encoding: "base64", content: appPkg });
        if (/\/contents\/public$/.test(url))
          return Response.json([{ name: "favicon.png", type: "file", size: 68 }]);
        if (/\/contents\/public\/favicon\.png$/.test(url))
          return Response.json({ encoding: "base64", content: pngIcon });
        if (/\/contents\/src\/app$/.test(url)) return Response.json([]);
        return new Response("not found", { status: 404 });
      } finally {
        inFlight--;
        if (isScan) scanInFlight--;
        else preScanInFlight--;
      }
    };

    return {
      request,
      stats: () => ({
        totalMaxInFlight,
        preScanMaxInFlight,
        scanMaxInFlight,
        requestedUrls,
      }),
    };
  };

  // Single repository: both pre-scan and per-repo scan must overlap in flight,
  // and /contents/app (matching both APP_SUBDIRS and ICON_DIRS) must only be fetched once.
  const singleRepo = [
    { id: 1, name: "solo", full_name: "acme/solo", owner: { login: "acme" }, archived: false, pushed_at: "2026-12-25T00:00:00Z" },
  ];
  const soloMock = makeMock(singleRepo);
  const soloRes = await github.importRepos("tok_solo", {}, soloMock.request);
  const soloStats = soloMock.stats();
  assert.equal(soloRes.projects.length, 1);
  assert.equal(soloRes.email, "team@example.com");
  assert.ok(
    soloStats.preScanMaxInFlight > 1,
    `Expected pre-scan requests to overlap in flight, got max ${soloStats.preScanMaxInFlight}`,
  );
  assert.ok(
    soloStats.scanMaxInFlight > 1,
    `Expected per-repo scan requests to overlap in flight, got max ${soloStats.scanMaxInFlight}`,
  );
  const appListingFetches = soloStats.requestedUrls.filter((u) =>
    u.endsWith("/repos/acme/solo/contents/app"),
  );
  assert.equal(
    appListingFetches.length,
    1,
    `Expected /contents/app to be fetched once and reused, got ${appListingFetches.length}`,
  );

  // Multi-repository run with explicit concurrency cap: total in-flight must never exceed cap.
  const manyRepos = Array.from({ length: 6 }, (_, i) => ({
    id: i + 1,
    name: `repo-${i + 1}`,
    full_name: `acme/repo-${i + 1}`,
    owner: { login: "acme" },
    archived: false,
    pushed_at: `2026-12-${String(20 + i).padStart(2, "0")}T00:00:00Z`,
  }));
  const cap = 4;
  const cappedMock = makeMock(manyRepos);
  const cappedRes = await github.importRepos(
    "tok_cap",
    { maxInFlight: cap },
    cappedMock.request,
  );
  const cappedStats = cappedMock.stats();
  assert.equal(cappedRes.projects.length, 6);
  assert.ok(
    cappedStats.totalMaxInFlight > 1,
    `Expected concurrent in-flight requests, got ${cappedStats.totalMaxInFlight}`,
  );
  assert.ok(
    cappedStats.totalMaxInFlight <= cap,
    `Expected max in-flight <= ${cap}, got ${cappedStats.totalMaxInFlight}`,
  );
});

test("importRepos preserves deterministic manifest order, skipped counts, 401 propagation, and strict icon priority", async () => {
  const delay = (ms) => new Promise((r) => setTimeout(r, ms));
  const b64 = (s) => Buffer.from(s).toString("base64");

  // 1. Deterministic manifest order + partial failure skipped counts.
  // Deliberately make earlier files and root manifests resolve SLOWER than later files/subdirs.
  const orderRes = await github.importRepos("tok_order", {}, async (url) => {
    if (url.endsWith("/user")) return new Response("err", { status: 500 });
    if (url.endsWith("/user/emails")) return new Response("err", { status: 500 });
    if (url.includes("/user/installations?")) return new Response("err", { status: 500 });
    if (url.includes("/user/repos?"))
      return Response.json([
        { id: 1, name: "mono", full_name: "acme/mono", owner: { login: "acme" }, archived: false, pushed_at: "2026-12-25T00:00:00Z" },
        { id: 2, name: "flaky", full_name: "acme/flaky", owner: { login: "acme" }, archived: false, pushed_at: "2026-12-24T00:00:00Z" },
      ]);

    // acme/mono: out-of-order response timings
    if (url.endsWith("/repos/acme/mono/contents"))
      return Response.json([
        { name: "package.json", type: "file", size: 120 },
        { name: "requirements.txt", type: "file", size: 80 },
        { name: ".env.example", type: "file", size: 60 },
        { name: "frontend", type: "dir" },
        { name: "backend", type: "dir" },
      ]);
    if (url.endsWith("/repos/acme/mono/contents/package.json")) {
      await delay(30);
      return Response.json({
        encoding: "base64",
        content: b64(JSON.stringify({ dependencies: { "@supabase/supabase-js": "^2", stripe: "^15" } })),
      });
    }
    if (url.endsWith("/repos/acme/mono/contents/requirements.txt")) {
      await delay(15);
      return Response.json({ encoding: "base64", content: b64("openai>=1.0\n") });
    }
    if (url.endsWith("/repos/acme/mono/contents/.env.example")) {
      await delay(5);
      return Response.json({ encoding: "base64", content: b64("POSTHOG_KEY=1\n") });
    }
    if (url.endsWith("/repos/acme/mono/contents/frontend")) {
      await delay(20);
      return Response.json([{ name: "package.json", type: "file", size: 80 }]);
    }
    if (url.endsWith("/repos/acme/mono/contents/frontend/package.json")) {
      await delay(10);
      return Response.json({
        encoding: "base64",
        content: b64(JSON.stringify({ dependencies: { "@clerk/nextjs": "^5" } })),
      });
    }
    if (url.endsWith("/repos/acme/mono/contents/backend")) {
      await delay(2);
      return Response.json([{ name: "requirements.txt", type: "file", size: 80 }]);
    }
    if (url.endsWith("/repos/acme/mono/contents/backend/requirements.txt")) {
      await delay(2);
      return Response.json({ encoding: "base64", content: b64("resend==2.0\n") });
    }

    // acme/flaky: 1 failed root manifest (500) + 1 failed subdir listing (500) + 1 failed subdir manifest (throw) = 3 skipped
    if (url.endsWith("/repos/acme/flaky/contents"))
      return Response.json([
        { name: "package.json", type: "file", size: 100 },
        { name: "requirements.txt", type: "file", size: 100 },
        { name: "api", type: "dir" },
        { name: "web", type: "dir" },
      ]);
    if (url.endsWith("/repos/acme/flaky/contents/package.json"))
      return new Response("server error", { status: 500 });
    if (url.endsWith("/repos/acme/flaky/contents/requirements.txt"))
      return Response.json({ encoding: "base64", content: b64("openai>=1.0\n") });
    if (url.endsWith("/repos/acme/flaky/contents/api"))
      return new Response("server error", { status: 500 });
    if (url.endsWith("/repos/acme/flaky/contents/web"))
      return Response.json([{ name: "package.json", type: "file", size: 100 }]);
    if (url.endsWith("/repos/acme/flaky/contents/web/package.json"))
      throw new Error("socket hang up");

    return new Response("not found", { status: 404 });
  });

  const mono = orderRes.projects.find((p) => p.name === "acme/mono");
  assert.deepEqual(
    mono.links.map((l) => l.name),
    ["GitHub", "Supabase", "Stripe", "OpenAI", "PostHog", "Clerk", "Resend"],
  );
  assert.equal(orderRes.skipped, 3);
  assert.equal(orderRes.needsInstall, true);

  // 2. HTTP 401 propagation on /user/repos page 1 (for token refresh in services.cjs).
  await assert.rejects(
    github.importRepos("tok_expired", {}, async (url) => {
      if (url.includes("/user/repos?")) return new Response("unauthorized", { status: 401 });
      if (url.endsWith("/user")) {
        await delay(15);
        return Response.json({ email: "dev@example.com" });
      }
      if (url.includes("/user/installations?")) {
        await delay(15);
        return Response.json({ installations: [] });
      }
      return new Response("not found", { status: 404 });
    }),
    { code: "denied" },
  );

  // 3. Strict icon priority: root > ICON_DIRS[0] > ICON_DIRS[1] > src/app,
  //    plus fallback when a higher-priority icon fetch fails.
  const iconPng = (tag) => b64(`PNG:${tag}`);
  const runIconScenario = async ({
    hasRoot = false,
    rootFail = false,
    dir0Fail = false,
    dir1Fail = false,
    dir0Present = true,
    dir1Present = true,
    srcPresent = true,
  }) => {
    const res = await github.importRepos("tok_icon", {}, async (url) => {
      if (url.endsWith("/user")) return Response.json({ email: "dev@example.com" });
      if (url.includes("/user/installations?")) return Response.json({ installations: [] });
      if (url.includes("/user/repos?"))
        return Response.json([
          { id: 1, name: "icon-repo", full_name: "acme/icon-repo", owner: { login: "acme" }, archived: false, pushed_at: "2026-12-25T00:00:00Z" },
        ]);
      if (url.endsWith("/repos/acme/icon-repo/contents")) {
        const entries = [];
        if (hasRoot) entries.push({ name: "icon.png", type: "file", size: 32 });
        if (dir0Present) entries.push({ name: "public", type: "dir" });
        if (dir1Present) entries.push({ name: "assets", type: "dir" });
        if (srcPresent) entries.push({ name: "src", type: "dir" });
        return Response.json(entries);
      }
      if (url.endsWith("/contents/icon.png")) {
        if (rootFail) return new Response("err", { status: 500 });
        return Response.json({ encoding: "base64", content: iconPng("root") });
      }
      // Make higher-priority ICON_DIRS[0] resolve SLOWER than ICON_DIRS[1] and src/app.
      if (url.endsWith("/contents/public")) {
        await delay(25);
        return Response.json([{ name: "favicon.png", type: "file", size: 32 }]);
      }
      if (url.endsWith("/contents/public/favicon.png")) {
        if (dir0Fail) return new Response("err", { status: 500 });
        return Response.json({ encoding: "base64", content: iconPng("dir0") });
      }
      if (url.endsWith("/contents/assets")) {
        await delay(10);
        return Response.json([{ name: "logo.png", type: "file", size: 32 }]);
      }
      if (url.endsWith("/contents/assets/logo.png")) {
        if (dir1Fail) return new Response("err", { status: 500 });
        return Response.json({ encoding: "base64", content: iconPng("dir1") });
      }
      if (url.endsWith("/contents/src/app")) {
        await delay(2);
        return Response.json([{ name: "icon.png", type: "file", size: 32 }]);
      }
      if (url.endsWith("/contents/src/app/icon.png")) {
        return Response.json({ encoding: "base64", content: iconPng("src-app") });
      }
      return new Response("not found", { status: 404 });
    });
    return res.projects[0].icon || "";
  };

  assert.equal(await runIconScenario({ hasRoot: true }), "data:image/png;base64," + iconPng("root"));
  assert.equal(await runIconScenario({ hasRoot: true, rootFail: true }), "data:image/png;base64," + iconPng("dir0"));
  assert.equal(await runIconScenario({ hasRoot: false }), "data:image/png;base64," + iconPng("dir0"));
  assert.equal(await runIconScenario({ hasRoot: false, dir0Fail: true }), "data:image/png;base64," + iconPng("dir1"));
  assert.equal(await runIconScenario({ hasRoot: false, dir0Fail: true, dir1Fail: true }), "data:image/png;base64," + iconPng("src-app"));
});

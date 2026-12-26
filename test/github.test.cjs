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

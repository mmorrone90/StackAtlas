const { test } = require("node:test");
const assert = require("node:assert/strict");
const cloudOAuth = require("../cloud_oauth.cjs");

test("providers reads public client IDs from env or config without secrets", () => {
  const map = cloudOAuth.providers(
    { supabase: "supa-pub-id" },
    { VERCEL_CLIENT_ID: "vercel-pub-id" },
  );
  assert.equal(map.Supabase.id, "supa-pub-id");
  assert.equal(map.Supabase.port, 43868);
  assert.equal(map.Vercel.id, "vercel-pub-id");
  assert.equal(map.Vercel.port, 43869);
  assert.equal("secret" in map.Supabase, false);
  assert.equal("secret" in map.Vercel, false);
});

test("Supabase and Vercel PKCE OAuth import projects without client_secret and reject bad state", async () => {
  for (const source of ["Supabase", "Vercel"]) {
    const p = {
      id: source.toLowerCase() + "-public-id",
      port: 0,
      callbackPath: "/callback",
      auth:
        source === "Supabase"
          ? "https://api.supabase.com/v1/oauth/authorize"
          : "https://vercel.com/oauth/authorize",
      token:
        source === "Supabase"
          ? "https://api.supabase.com/v1/oauth/token"
          : "https://api.vercel.com/login/oauth/token",
      ...(source === "Vercel" ? { scope: "openid profile email" } : {}),
    };
    const open = async (url) => {
      const u = new URL(url);
      assert.equal(u.searchParams.get("code_challenge_method"), "S256");
      assert.ok(u.searchParams.get("code_challenge"));
      if (source === "Vercel")
        assert.equal(u.searchParams.get("scope"), "openid profile email");
      const back = new URL(u.searchParams.get("redirect_uri"));
      back.searchParams.set("code", "auth-code-123");
      assert.equal((await fetch(back)).status, 400);
      back.searchParams.set("state", u.searchParams.get("state"));
      assert.equal((await fetch(back)).status, 200);
    };
    const secretToken = "oauth_ephemeral_token_value";
    const request = async (url, opts) => {
      assert.equal(opts.redirect, "error");
      if (url === p.token) {
        assert.equal(opts.body.get("client_secret"), null);
        assert.ok(opts.body.get("code_verifier"));
        return Response.json({ access_token: secretToken });
      }
      if (url === "https://api.vercel.com/login/oauth/userinfo")
        return Response.json({ email: "Owner@Example.com" });
      if (url === "https://api.supabase.com/v1/projects")
        return Response.json([{ id: "s1", name: "my-db" }]);
      if (url === "https://api.vercel.com/v9/projects?limit=100")
        return Response.json({ projects: [{ id: "v1", name: "my-site" }] });
      throw Error("Unexpected URL: " + url);
    };
    const out = await cloudOAuth.importWithOAuth(source, p, open, request);
    assert.equal(out.projects.length, 1);
    assert.equal(out.projects[0].links[0].name, source);
    assert.deepEqual(out.projects[0].sources, [source]);
    assert.ok(!JSON.stringify(out).includes(secretToken));
    if (source === "Vercel") assert.equal(out.email, "owner@example.com");
  }
});

test("handles access_denied and abort cleanly", async () => {
  const p = {
    id: "pub",
    port: 0,
    callbackPath: "/callback",
    auth: "https://vercel.com/oauth/authorize",
    token: "https://api.vercel.com/login/oauth/token",
  };
  await assert.rejects(
    cloudOAuth.authorize(
      p,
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

  const ctrl = new AbortController();
  await assert.rejects(
    cloudOAuth.authorize(p, async () => ctrl.abort(), fetch, ctrl.signal),
    { code: "cancelled" },
  );
});

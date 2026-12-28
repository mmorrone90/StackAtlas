const crypto = require("node:crypto");
const http = require("node:http");
const { id } = require("./discovery.cjs");
const { failure } = require("./identity.cjs");

function providers(config = {}, env = process.env) {
  const supabase = String(env.SUPABASE_CLIENT_ID || config.supabase || "").trim();
  const vercel = String(env.VERCEL_CLIENT_ID || config.vercel || "").trim();
  return {
    ...(supabase
      ? {
          Supabase: {
            id: supabase,
            port: 43868,
            callbackPath: "/callback",
            auth: "https://api.supabase.com/v1/oauth/authorize",
            token: "https://api.supabase.com/v1/oauth/token",
          },
        }
      : {}),
    ...(vercel
      ? {
          Vercel: {
            id: vercel,
            port: 43869,
            callbackPath: "/callback",
            auth: "https://vercel.com/oauth/authorize",
            token: "https://api.vercel.com/login/oauth/token",
            scope: "openid profile email",
          },
        }
      : {}),
  };
}

async function authorizeGrant(p, open, request = fetch, signal) {
  const state = crypto.randomUUID();
  const verifier = crypto.randomBytes(48).toString("base64url");
  const challenge = crypto
    .createHash("sha256")
    .update(verifier)
    .digest("base64url");
  let redirectUri;
  const code = await new Promise((resolve, reject) => {
    let ended = false;
    const done = (value, reason = "cancelled") => {
      if (ended) return;
      ended = true;
      clearTimeout(timer);
      server.close();
      signal?.removeEventListener("abort", cancel);
      value ? resolve(value) : reject(failure(reason));
    };
    const cancel = () => done(null, "cancelled");
    const callbackPath = p.callbackPath || "/callback";
    const server = http.createServer((req, res) => {
      if (!redirectUri) {
        res.writeHead(400);
        res.end();
        return;
      }
      const host = new URL(redirectUri).host;
      if (
        req.method !== "GET" ||
        req.headers.host !== host ||
        !req.url ||
        req.url.startsWith("//") ||
        !req.url.startsWith(callbackPath + "?")
      ) {
        res.writeHead(400);
        res.end();
        return;
      }
      let url;
      try {
        url = new URL(req.url, redirectUri);
      } catch {
        res.writeHead(400);
        res.end();
        return;
      }
      if (
        url.pathname !== callbackPath ||
        url.searchParams.get("state") !== state
      ) {
        res.writeHead(400);
        res.end();
        return;
      }
      const oauthError = url.searchParams.get("error");
      if (oauthError === "access_denied" || oauthError === "consent_required") {
        res.writeHead(200, {
          "Content-Type": "text/plain; charset=utf-8",
          "Cache-Control": "no-store",
          "Referrer-Policy": "no-referrer",
          Connection: "close",
        });
        res.end(
          "Authorization was not granted. You can close this tab and return to StackAtlas.",
        );
        done(null, "denied");
        return;
      }
      const value = url.searchParams.get("code");
      res.writeHead(200, {
        "Content-Type": "text/plain; charset=utf-8",
        "Cache-Control": "no-store",
        "Referrer-Policy": "no-referrer",
        Connection: "close",
      });
      res.end(
        "Return to StackAtlas to finish importing projects. You can close this tab.",
      );
      done(value);
    });
    const timer = setTimeout(cancel, 180000);
    signal?.addEventListener("abort", cancel, { once: true });
    server.on("error", () => done(null, "browser"));
    server.listen(p.port ?? 0, "127.0.0.1", () => {
      redirectUri =
        "http://127.0.0.1:" +
        server.address().port +
        (p.callbackPath || "/callback");
      const params = new URLSearchParams({
        client_id: p.id,
        redirect_uri: redirectUri,
        response_type: "code",
        state,
        ...(p.scope ? { scope: p.scope } : {}),
        code_challenge_method: "S256",
        code_challenge: challenge,
      });
      Promise.resolve()
        .then(() => open(p.auth + "?" + params))
        .catch(() => done(null, "browser"));
    });
  });

  const res = await request(p.token, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      Accept: "application/json",
      "User-Agent": "StackAtlas",
    },
    body: new URLSearchParams({
      grant_type: "authorization_code",
      client_id: p.id,
      code,
      redirect_uri: redirectUri,
      code_verifier: verifier,
    }),
    redirect: "error",
    signal: AbortSignal.timeout(25000),
  });
  if (!res.ok) throw failure("network");
  const data = await res.json();
  if (!data.access_token) throw failure("network");
  return {
    accessToken: String(data.access_token),
    refreshToken: data.refresh_token ? String(data.refresh_token) : "",
  };
}

async function authorize(p, open, request = fetch, signal) {
  const grant = await authorizeGrant(p, open, request, signal);
  return grant.accessToken;
}

async function refreshGrant(p, refreshToken, request = fetch) {
  const res = await request(p.token, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      Accept: "application/json",
      "User-Agent": "StackAtlas",
    },
    body: new URLSearchParams({
      grant_type: "refresh_token",
      client_id: p.id,
      refresh_token: refreshToken,
    }),
    redirect: "error",
    signal: AbortSignal.timeout(25000),
  });
  if (res.status === 400 || res.status === 401) throw failure("reconnect");
  if (!res.ok) throw failure("network");
  const data = await res.json();
  if (data.access_token) {
    return {
      accessToken: String(data.access_token),
      refreshToken: data.refresh_token
        ? String(data.refresh_token)
        : refreshToken,
    };
  }
  if (data.error === "invalid_grant") throw failure("reconnect");
  throw failure("network");
}

async function fetchOAuthProjects(source, token, request = fetch) {
  const headers = {
    Authorization: "Bearer " + token,
    "User-Agent": "StackAtlas",
  };
  let email = "";
  if (source === "Vercel") {
    try {
      const userRes = await request(
        "https://api.vercel.com/login/oauth/userinfo",
        {
          headers,
          redirect: "error",
          signal: AbortSignal.timeout(15000),
        },
      );
      if (userRes.ok) {
        const userBody = await userRes.json();
        if (userBody?.email)
          email = String(userBody.email).trim().toLowerCase();
      }
    } catch {}
  }
  const url =
    source === "Supabase"
      ? "https://api.supabase.com/v1/projects"
      : source === "Vercel"
        ? "https://api.vercel.com/v9/projects?limit=100"
        : null;
  if (!url) throw failure("network");
  const res = await request(url, {
    headers,
    redirect: "error",
    signal: AbortSignal.timeout(25000),
  });
  if (!res.ok)
    throw failure(
      res.status === 401 || res.status === 403
        ? "denied"
        : res.status === 429
          ? "rate_limited"
          : "network",
    );
  const body = await res.json();
  const rows = source === "Vercel" ? body.projects : body;
  if (!Array.isArray(rows)) throw failure("network");
  return {
    projects: rows.map((row) => ({
      id: id(source, row.id),
      name: row.name,
      email,
      links: [{ name: source, ...(email ? { account: email } : {}) }],
      sources: [source],
    })),
    email,
    skipped: 0,
  };
}

async function importWithOAuth(source, p, open, request = fetch, signal) {
  const grant = await authorizeGrant(p, open, request, signal);
  return fetchOAuthProjects(source, grant.accessToken, request);
}

module.exports = {
  providers,
  authorize,
  authorizeGrant,
  refreshGrant,
  fetchOAuthProjects,
  importWithOAuth,
};

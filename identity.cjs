const crypto = require("node:crypto");
const http = require("node:http");
const { existsSync, readFileSync } = require("node:fs");
const path = require("node:path");
const ms = "https://login.microsoftonline.com/common/oauth2/v2.0/";
const googleBase = "https://gmail.googleapis.com/gmail/v1/users/me";
const graph = "https://graph.microsoft.com/v1.0/me";
function providers(env = process.env, config = null) {
  if (!config) {
    const file = path.join(__dirname, "clients.json");
    config = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : {};
  }
  const google = env.GOOGLE_CLIENT_ID || config.google;
  const secret = env.GOOGLE_CLIENT_SECRET || config.googleDesktopSecret;
  const microsoft = env.MICROSOFT_CLIENT_ID || config.microsoft;
  return {
    ...require("./zoho.cjs").client(config, env),
    ...(google && secret
      ? {
          Google: {
            id: google,
            secret,
            auth: "https://accounts.google.com/o/oauth2/v2/auth",
            token: "https://oauth2.googleapis.com/token",
            profile: googleBase + "/profile",
            scope: "https://www.googleapis.com/auth/gmail.readonly",
          },
        }
      : {}),
    ...(microsoft
      ? {
          Microsoft: {
            id: microsoft,
            auth: ms + "authorize",
            token: ms + "token",
            profile: graph + "?$select=id,mail,userPrincipalName",
            scope:
              "offline_access https://graph.microsoft.com/User.Read https://graph.microsoft.com/Mail.Read",
          },
        }
      : {}),
  };
}
const failure = (code, extra) =>
  Object.assign(new Error(code), { code }, extra);
function parseRetryAfter(res) {
  const raw = res.headers?.get?.("retry-after");
  if (!raw) return 15 * 60 * 1000;
  const secs = Number(raw);
  if (Number.isFinite(secs) && secs > 0)
    return Math.min(3600000, Math.max(1000, Math.round(secs * 1000)));
  const date = Date.parse(raw);
  if (Number.isFinite(date) && date > Date.now())
    return Math.min(3600000, Math.max(1000, date - Date.now()));
  return 15 * 60 * 1000;
}
async function readErrorText(res) {
  try {
    return (await res.text()).slice(0, 2000);
  } catch {
    return "";
  }
}
async function classifyHttpError(res) {
  if (res.status === 429)
    return failure("rate_limited", { retryAfterMs: parseRetryAfter(res) });
  if (res.status === 401) return failure("reconnect");
  const text = await readErrorText(res);
  if (res.status === 403) {
    if (/rateLimitExceeded|userRateLimitExceeded|quota/i.test(text))
      return failure("rate_limited", { retryAfterMs: parseRetryAfter(res) });
    if (/insufficientPermissions|accessNotConfigured/i.test(text))
      return failure("denied");
    return failure("reconnect");
  }
  if (
    [400, 404].includes(res.status) &&
    /Mail service not enabled|failedPrecondition|MailboxNotEnabledForRESTAPI/i.test(
      text,
    )
  )
    return failure("no_mail");
  return failure("network");
}
async function exchange(p, params, request = fetch) {
  const res = await request(p.token, {
    method: "POST",
    redirect: "error",
    body: new URLSearchParams({
      ...params,
      client_id: p.id,
      ...(p.secret ? { client_secret: p.secret } : {}),
    }),
    signal: AbortSignal.timeout(25000),
  });
  if (res.status === 429)
    throw failure("rate_limited", { retryAfterMs: parseRetryAfter(res) });
  const data = await res.json();
  if (!res.ok || !data.access_token)
    throw failure(
      data.error === "access_denied"
        ? "denied"
        : ["invalid_grant", "interaction_required", "invalid_client"].includes(
              data.error,
            )
          ? "reconnect"
          : "network",
    );
  return data;
}
async function signIn(p, open, request = fetch, signal, expected = "") {
  const state = crypto.randomUUID(),
    verifier = crypto.randomBytes(48).toString("base64url");
  let redirect_uri;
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
    function cancel() {
      done();
    }
    const server = http.createServer((req, res) => {
      if (
        req.method !== "GET" ||
        req.headers.host !== new URL(redirect_uri).host ||
        !req.url.startsWith("/?")
      ) {
        res.writeHead(400);
        res.end();
        return;
      }
      const url = new URL(req.url, redirect_uri);
      if (url.searchParams.get("state") !== state) {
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
          "Sign in was not granted. You can close this tab and return to StackAtlas.",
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
        "Return to StackAtlas to finish connecting your inbox. You can close this tab.",
      );
      done(value);
    });
    const timer = setTimeout(cancel, 180000);
    signal?.addEventListener("abort", cancel, { once: true });
    server.on("error", () => done(null, "browser"));
    server.listen(p.port || 0, "127.0.0.1", () => {
      redirect_uri = "http://127.0.0.1:" + server.address().port + "/";
      const params = new URLSearchParams({
        client_id: p.id,
        redirect_uri,
        state,
        response_type: "code",
        scope: p.scope,
        prompt: p.zoho
          ? "consent"
          : p.secret
            ? "consent select_account"
            : "select_account",
        ...(p.secret || p.zoho ? { access_type: "offline" } : {}),
        code_challenge_method: "S256",
        code_challenge: crypto
          .createHash("sha256")
          .update(verifier)
          .digest("base64url"),
      });
      Promise.resolve()
        .then(() => open(p.auth + "?" + params))
        .catch(() => done(null, "browser"));
    });
  });
  const data = await exchange(
    p,
    {
      code,
      redirect_uri,
      grant_type: "authorization_code",
      code_verifier: verifier,
    },
    request,
  );
  if (!data.refresh_token) throw failure("reconnect");
  if (p.zoho)
    return {
      ...(await require("./zoho.cjs").profile(
        data.access_token,
        expected,
        request,
      )),
      refresh: data.refresh_token,
      access: data.access_token,
    };
  const r = await get(p.profile, data.access_token, request);
  const profile = await r.json();
  const email = (
    profile.emailAddress ||
    profile.mail ||
    profile.userPrincipalName ||
    ""
  )
    .trim()
    .toLowerCase();
  if (!email.includes("@")) throw failure("profile");
  return { email, refresh: data.refresh_token, access: data.access_token };
}
async function get(url, token, request = fetch) {
  const res = await request(url, {
    headers: { Authorization: "Bearer " + token },
    redirect: "error",
    signal: AbortSignal.timeout(25000),
  });
  if (!res.ok) throw await classifyHttpError(res);
  return res;
}
module.exports = {
  signIn,
  providers,
  exchange,
  get,
  googleBase,
  graph,
  failure,
  classifyHttpError,
  parseRetryAfter,
};

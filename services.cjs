const fs = require("node:fs");
const path = require("node:path");
const { id } = require("./discovery.cjs");
const { failure } = require("./identity.cjs");
const HOUR = 3600000;

function serviceManager({
  store,
  deliver,
  notify,
  githubClientId = () => null,
  cloudOAuthProviders = () => ({}),
  githubMod = require("./github.cjs"),
  cloudOAuthMod = require("./cloud_oauth.cjs"),
  cloudFn = require("./connectors.cjs").cloud,
  clouds = require("./connectors.cjs").clouds,
  scanFn = require("./discovery.cjs").scan,
  salt = null,
  getFingerprints = () => true,
  existsSync = null,
  now = Date.now,
  request = fetch,
}) {
  async function pathExists(folderPath) {
    if (existsSync) return Boolean(existsSync(folderPath));
    try {
      await fs.promises.access(folderPath);
      return true;
    } catch {
      return false;
    }
  }
  let rows = [],
    locked = false;
  const running = new Set();
  try {
    rows = store.load();
  } catch {
    locked = true;
  }

  function status() {
    return {
      secure: !locked && store.available(),
      accounts: rows.map(
        ({
          id,
          source,
          email,
          authType,
          folderPath,
          label,
          last,
          lastCount,
          needsInstall,
          paused,
          issue,
          retryAfter,
          skipped,
        }) => ({
          id,
          source,
          email,
          authType,
          ...(folderPath ? { folderPath } : {}),
          ...(label ? { label } : {}),
          last,
          lastCount,
          needsInstall: Boolean(needsInstall),
          paused: Boolean(paused),
          issue: issue || null,
          retryAfter,
          skipped: skipped || 0,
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

  async function connectToken({ source, email, token }) {
    if (!status().secure) throw failure("locked");
    if (!Object.hasOwn(clouds, source)) throw failure("unavailable");
    const cleanEmail = String(email || "").trim().toLowerCase();
    const cleanToken = String(token || "").trim();
    if (!cleanToken) throw failure("denied");
    const key = id(source, cleanEmail || source);
    if (running.has(key)) throw failure("busy");
    running.add(key);
    publish();
    try {
      const res = await cloudFn({
        source,
        token: cleanToken,
        email: cleanEmail,
      });
      if (deliver) await deliver(res, source, cleanEmail);
      const entry = {
        id: key,
        source,
        email: cleanEmail,
        authType: "token",
        token: cleanToken,
        refresh: "",
        last: now(),
        lastCount: res?.projects?.length || 0,
        needsInstall: false,
        issue: null,
        skipped: res?.skipped || 0,
        paused: false,
      };
      write([...rows.filter((s) => s.id !== key), entry]);
      return { ...res, email: cleanEmail };
    } finally {
      running.delete(key);
      publish();
    }
  }

  function saveOAuthConnection({ source, authType, token, refresh, result }) {
    if (!status().secure || !source || !token) return;
    const cleanEmail = String(result?.email || "").trim().toLowerCase();
    const key = id(source, cleanEmail || source);
    const entry = {
      id: key,
      source,
      email: cleanEmail,
      authType,
      token: String(token),
      refresh: refresh ? String(refresh) : "",
      last: now(),
      lastCount: result?.projects?.length || 0,
      needsInstall: Boolean(result?.needsInstall),
      issue: null,
      skipped: result?.skipped || 0,
      paused: false,
    };
    write([...rows.filter((s) => s.id !== key), entry]);
  }

  function saveFolderConnection({ folderPath, result }) {
    if (!status().secure || !folderPath) return;
    const key = id("Project folder", folderPath);
    const entry = {
      id: key,
      source: "Project folder",
      authType: "folder",
      folderPath,
      label: path.basename(folderPath) || folderPath,
      email: "",
      token: "",
      refresh: "",
      last: now(),
      lastCount: result?.projects?.length || 0,
      needsInstall: false,
      issue: null,
      skipped: result?.skipped || 0,
      paused: false,
    };
    write([...rows.filter((s) => s.id !== key), entry]);
  }

  async function sync(key) {
    const s = rows.find((item) => item.id === key);
    if (!s || s.paused || running.has(key) || locked) return;
    const active = () => rows.includes(s) && !s.paused;
    running.add(key);
    publish();
    try {
      let res;
      if (s.authType === "folder") {
        if (!s.folderPath || !(await pathExists(s.folderPath))) {
          throw failure("missing");
        }
        if (!active()) return;
        res = await scanFn(s.folderPath, salt, {
          fingerprints: getFingerprints(),
        });
      } else if (s.authType === "github_device") {
        try {
          res = await githubMod.importRepos(s.token, {}, request);
        } catch (e) {
          const clientId = githubClientId();
          if (e.code === "denied" && s.refresh && clientId) {
            const grant = await githubMod.refreshDeviceToken(
              clientId,
              s.refresh,
              request,
            );
            if (!active()) return;
            s.token = grant.accessToken;
            if (grant.refreshToken) s.refresh = grant.refreshToken;
            store.save(rows);
            res = await githubMod.importRepos(s.token, {}, request);
          } else {
            throw e;
          }
        }
      } else if (s.authType === "oauth") {
        try {
          res = await cloudOAuthMod.fetchOAuthProjects(
            s.source,
            s.token,
            request,
          );
        } catch (e) {
          const provider = cloudOAuthProviders()?.[s.source];
          if (e.code === "denied" && s.refresh && provider) {
            const grant = await cloudOAuthMod.refreshGrant(
              provider,
              s.refresh,
              request,
            );
            if (!active()) return;
            s.token = grant.accessToken;
            if (grant.refreshToken) s.refresh = grant.refreshToken;
            store.save(rows);
            res = await cloudOAuthMod.fetchOAuthProjects(
              s.source,
              s.token,
              request,
            );
          } else {
            throw e;
          }
        }
      } else {
        res = await cloudFn({
          source: s.source,
          token: s.token,
          email: s.email,
        });
      }
      if (!active()) return;
      if (deliver) await deliver(res, s.source, res?.email || s.email);
      s.last = now();
      s.lastCount = res?.projects?.length || 0;
      s.needsInstall = Boolean(res?.needsInstall);
      s.skipped = res?.skipped || 0;
      if (res?.email) s.email = String(res.email).trim().toLowerCase();
      s.issue = null;
      delete s.retryAfter;
      store.save(rows);
    } catch (e) {
      if (active()) {
        s.issue =
          e.code === "missing"
            ? "missing"
            : e.code === "reconnect" || e.code === "denied"
              ? "reconnect"
              : e.code === "rate_limited"
                ? "rate_limited"
                : "retry";
        if (e.code === "rate_limited") {
          s.retryAfter = now() + (e.retryAfterMs || 15 * 60 * 1000);
        }
        try {
          store.save(rows);
        } catch {
          s.issue = "storage";
        }
      }
    } finally {
      running.delete(key);
      publish();
    }
  }

  function change({ action, key }) {
    if (action === "clear") {
      write([]);
      locked = false;
      publish();
      return;
    }
    if (locked) throw failure("locked");
    if (action === "sync") return sync(key);
    if (action === "syncAll") {
      return Promise.all(
        rows
          .filter(
            (s) =>
              !s.paused &&
              !running.has(s.id) &&
              !["reconnect", "denied", "missing"].includes(s.issue),
          )
          .map((s) => sync(s.id)),
      );
    }
    if (action === "disconnect") write(rows.filter((s) => s.id !== key));
    if (action === "pause") {
      write(rows.map((s) => (s.id === key ? { ...s, paused: !s.paused } : s)));
      if (!rows.find((s) => s.id === key)?.paused) void sync(key);
    }
  }

  function tick() {
    for (const s of rows) {
      if (
        !s.paused &&
        !["reconnect", "denied", "missing"].includes(s.issue) &&
        (!s.retryAfter || now() >= s.retryAfter) &&
        (!s.last || now() - s.last >= HOUR)
      ) {
        void sync(s.id);
      }
    }
  }

  return {
    status,
    connectToken,
    saveOAuthConnection,
    saveFolderConnection,
    change,
    tick,
  };
}

module.exports = { serviceManager };

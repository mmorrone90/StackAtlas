const { service, id } = require("./discovery.cjs");
const { failure } = require("./identity.cjs");

const DEVICE_CODE_URL = "https://github.com/login/device/code";
const ACCESS_TOKEN_URL = "https://github.com/login/oauth/access_token";
const API_BASE = "https://api.github.com";
const MANIFEST_RE =
  /^(?:package\.json|pyproject\.toml|requirements\.txt|Cargo\.toml|go\.mod|vercel\.json|netlify\.toml|firebase\.json|railway\.json|pubspec\.yaml|composer\.json)$/;
const DEP_FILE_RE =
  /^(?:package\.json|pyproject\.toml|requirements\.txt|Cargo\.toml|go\.mod|pubspec\.yaml|composer\.json)$/;
const SAFE_ENV_TEMPLATES = new Set([
  ".env.example",
  ".env.sample",
  ".env.template",
]);
const APP_SUBDIRS = new Set([
  "web",
  "app",
  "apps",
  "frontend",
  "backend",
  "server",
  "client",
  "api",
]);
const ICON_FILES = [
  "icon.svg",
  "icon.png",
  "favicon.svg",
  "favicon.png",
  "logo.svg",
  "logo.png",
  "apple-touch-icon.png",
  "favicon.ico",
];
const ICON_DIRS = new Set(["public", "app", "assets", "build", "static"]);
const ICON_MIME = {
  svg: "image/svg+xml",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
  ico: "image/x-icon",
};
const DEFAULT_MAX_IN_FLIGHT = 16;

function createConcurrencyLimiter(maxConcurrent) {
  const limit = Math.max(1, Number(maxConcurrent) || DEFAULT_MAX_IN_FLIGHT);
  let active = 0;
  const queue = [];
  return function runLimited(fn) {
    return new Promise((resolve, reject) => {
      const start = () => {
        active++;
        Promise.resolve()
          .then(fn)
          .then(resolve, reject)
          .finally(() => {
            active--;
            if (queue.length > 0) queue.shift()();
          });
      };
      if (active < limit) start();
      else queue.push(start);
    });
  };
}

function client(config = {}, env = process.env) {
  const value = String(env.GITHUB_CLIENT_ID || config.github || "").trim();
  return value || null;
}

function defaultSleep(ms, signal) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(failure("cancelled"));
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(failure("cancelled"));
    };
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

async function startDeviceFlow(clientId, request = fetch) {
  const res = await request(DEVICE_CODE_URL, {
    method: "POST",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/x-www-form-urlencoded",
      "User-Agent": "StackAtlas",
    },
    body: new URLSearchParams({ client_id: clientId }),
    redirect: "error",
    signal: AbortSignal.timeout(20000),
  });
  if (!res.ok) throw failure("network");
  const data = await res.json();
  if (
    !data.device_code ||
    !data.user_code ||
    typeof data.verification_uri !== "string" ||
    !data.verification_uri.startsWith("https://github.com/")
  )
    throw failure("network");
  return {
    deviceCode: String(data.device_code),
    userCode: String(data.user_code),
    verificationUri: data.verification_uri,
    intervalMs: Math.max(5000, Number(data.interval || 5) * 1000),
    expiresAt: Date.now() + Number(data.expires_in || 900) * 1000,
  };
}

async function pollDeviceGrant(
  clientId,
  deviceCode,
  intervalMs,
  expiresAt,
  signal,
  request = fetch,
  sleep = defaultSleep,
) {
  let delay = Math.max(100, Number(intervalMs) || 5000);
  while (!signal?.aborted && Date.now() < expiresAt) {
    await sleep(delay, signal);
    if (signal?.aborted) throw failure("cancelled");
    const res = await request(ACCESS_TOKEN_URL, {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/x-www-form-urlencoded",
        "User-Agent": "StackAtlas",
      },
      body: new URLSearchParams({
        client_id: clientId,
        device_code: deviceCode,
        grant_type: "urn:ietf:params:oauth:grant-type:device_code",
      }),
      redirect: "error",
      signal: AbortSignal.timeout(20000),
    });
    if (!res.ok) throw failure("network");
    const data = await res.json();
    if (data.access_token)
      return {
        accessToken: String(data.access_token),
        refreshToken: data.refresh_token ? String(data.refresh_token) : "",
      };
    if (data.error === "authorization_pending") continue;
    if (data.error === "slow_down") {
      delay += 5000;
      continue;
    }
    if (data.error === "access_denied") throw failure("denied");
    if (data.error === "expired_token") throw failure("expired");
    throw failure("network");
  }
  throw failure(signal?.aborted ? "cancelled" : "expired");
}

async function pollDeviceToken(
  clientId,
  deviceCode,
  intervalMs,
  expiresAt,
  signal,
  request = fetch,
  sleep = defaultSleep,
) {
  const grant = await pollDeviceGrant(
    clientId,
    deviceCode,
    intervalMs,
    expiresAt,
    signal,
    request,
    sleep,
  );
  return grant.accessToken;
}

async function refreshDeviceToken(clientId, refreshToken, request = fetch) {
  const res = await request(ACCESS_TOKEN_URL, {
    method: "POST",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/x-www-form-urlencoded",
      "User-Agent": "StackAtlas",
    },
    body: new URLSearchParams({
      client_id: clientId,
      grant_type: "refresh_token",
      refresh_token: refreshToken,
    }),
    redirect: "error",
    signal: AbortSignal.timeout(20000),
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
  if (data.error === "invalid_grant" || data.error === "bad_refresh_token")
    throw failure("reconnect");
  throw failure("network");
}

function ghHeaders(token) {
  return {
    Authorization: "Bearer " + token,
    Accept: "application/vnd.github+json",
    "User-Agent": "StackAtlas",
    "X-GitHub-Api-Version": "2022-11-28",
  };
}

async function apiJson(url, token, request) {
  const res = await request(url, {
    headers: ghHeaders(token),
    redirect: "error",
    signal: AbortSignal.timeout(15000),
  });
  if (res.status === 404) return null;
  if (!res.ok) throw failure(res.status === 401 ? "denied" : "network");
  return res.json();
}

function extractServices(fileName, content, add) {
  if (SAFE_ENV_TEMPLATES.has(fileName)) {
    for (const line of String(content || "").split(/\r?\n/)) {
      const match = line.match(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=/);
      if (match) add(service(match[1]));
    }
    return;
  }
  add(service(fileName));
  if (fileName === "package.json") {
    try {
      const pkg = JSON.parse(content);
      for (const dep of Object.keys({
        ...pkg.dependencies,
        ...pkg.devDependencies,
      }))
        add(service(dep));
    } catch {}
    return;
  }
  for (const line of String(content || "").split(/\r?\n/)) {
    add(service(line.trim().split(/[ =:@]/)[0]));
  }
}

async function scanDirectoryEntries(base, subPath, entries, token, request) {
  const services = [];
  const collect = (name) => {
    if (name) services.push(name);
  };
  let skipped = 0;
  const prefix = subPath ? encodeURIComponent(subPath) + "/" : "";
  const manifests = entries.filter(
    (entry) =>
      entry &&
      entry.type === "file" &&
      typeof entry.name === "string" &&
      (MANIFEST_RE.test(entry.name) || SAFE_ENV_TEMPLATES.has(entry.name)),
  );
  for (const entry of manifests) {
    if (MANIFEST_RE.test(entry.name)) collect(service(entry.name));
  }
  const filesToRead = manifests
    .filter(
      (entry) =>
        (DEP_FILE_RE.test(entry.name) || SAFE_ENV_TEMPLATES.has(entry.name)) &&
        Number(entry.size || 0) <= 262144,
    )
    .slice(0, 4);
  const readResults = await Promise.all(
    filesToRead.map(async (entry) => {
      try {
        const file = await apiJson(
          base + "/" + prefix + encodeURIComponent(entry.name),
          token,
          request,
        );
        if (file?.encoding === "base64" && typeof file.content === "string") {
          const text = Buffer.from(
            file.content.replace(/\s+/g, ""),
            "base64",
          ).toString("utf8");
          return { name: entry.name, text, failed: false };
        }
        return { name: entry.name, text: null, failed: false };
      } catch {
        return { name: entry.name, text: null, failed: true };
      }
    }),
  );
  for (const result of readResults) {
    if (result.failed) {
      skipped++;
    } else if (result.text !== null) {
      extractServices(result.name, result.text, collect);
    }
  }
  return { services, skipped };
}

async function fetchIconEntry(fileUrl, entryName, token, request) {
  const ext = String(entryName || "")
    .split(".")
    .pop()
    .toLowerCase();
  const mime = ICON_MIME[ext];
  if (!mime) return "";
  try {
    const file = await apiJson(fileUrl, token, request);
    if (file?.encoding === "base64" && typeof file.content === "string") {
      const clean = file.content.replace(/\s+/g, "");
      if (!clean) return "";
      const decoded = Buffer.from(clean, "base64");
      if (decoded.length <= 0 || decoded.length > 49152) return "";
      return "data:" + mime + ";base64," + clean;
    }
  } catch {}
  return "";
}

function pickIconEntry(entries) {
  if (!Array.isArray(entries)) return null;
  for (const target of ICON_FILES) {
    const hit = entries.find(
      (entry) =>
        entry &&
        entry.type === "file" &&
        typeof entry.name === "string" &&
        entry.name.toLowerCase() === target &&
        Number(entry.size || 0) > 0 &&
        Number(entry.size || 0) <= 49152,
    );
    if (hit) return hit;
  }
  return null;
}

async function findRepoIcon(base, entries, token, request, fetchDirListing) {
  const rootHit = pickIconEntry(entries);
  if (rootHit) {
    const icon = await fetchIconEntry(
      base + "/" + encodeURIComponent(rootHit.name),
      rootHit.name,
      token,
      request,
    );
    if (icon) return icon;
  }
  const probeDirs = entries
    .filter(
      (entry) =>
        entry &&
        entry.type === "dir" &&
        typeof entry.name === "string" &&
        ICON_DIRS.has(entry.name.toLowerCase()),
    )
    .slice(0, 2)
    .map((dir) => ({
      relPath: dir.name,
      encodedPath: encodeURIComponent(dir.name),
    }));
  if (
    entries.some(
      (entry) =>
        entry &&
        entry.type === "dir" &&
        typeof entry.name === "string" &&
        entry.name.toLowerCase() === "src",
    )
  ) {
    probeDirs.push({ relPath: "src/app", encodedPath: "src/app" });
  }
  if (probeDirs.length === 0) return "";
  const listings = await Promise.all(
    probeDirs.map(async (dir) => {
      try {
        return await fetchDirListing(dir.relPath);
      } catch {
        return null;
      }
    }),
  );
  for (let i = 0; i < probeDirs.length; i++) {
    const hit = pickIconEntry(listings[i]);
    if (hit) {
      const icon = await fetchIconEntry(
        base +
          "/" +
          probeDirs[i].encodedPath +
          "/" +
          encodeURIComponent(hit.name),
        hit.name,
        token,
        request,
      );
      if (icon) return icon;
    }
  }
  return "";
}

async function scanRepoManifests(row, token, request) {
  const owner = row.owner?.login;
  const repo = row.name;
  const links = [{ name: "GitHub", ...(owner ? { account: "@" + owner } : {}) }];
  const add = (name) => {
    if (name && !links.some((l) => l.name === name)) links.push({ name });
  };
  if (!owner || !repo) return { links, icon: "", skipped: 0 };
  const base =
    API_BASE +
    "/repos/" +
    encodeURIComponent(owner) +
    "/" +
    encodeURIComponent(repo) +
    "/contents";
  let entries;
  try {
    entries = await apiJson(base, token, request);
  } catch {
    return { links, icon: "", skipped: 1 };
  }
  if (!Array.isArray(entries)) return { links, icon: "", skipped: 0 };

  const dirCache = new Map();
  const fetchDirListing = (relPath) => {
    if (!dirCache.has(relPath)) {
      const encodedPath = relPath
        .split("/")
        .map(encodeURIComponent)
        .join("/");
      dirCache.set(relPath, apiJson(base + "/" + encodedPath, token, request));
    }
    return dirCache.get(relPath);
  };

  const rootScanPromise = scanDirectoryEntries(base, "", entries, token, request);
  const subdirs = entries
    .filter(
      (entry) =>
        entry &&
        entry.type === "dir" &&
        typeof entry.name === "string" &&
        APP_SUBDIRS.has(entry.name.toLowerCase()),
    )
    .slice(0, 2);
  const subdirPromises = subdirs.map(async (dir) => {
    try {
      const subEntries = await fetchDirListing(dir.name);
      if (Array.isArray(subEntries)) {
        return await scanDirectoryEntries(
          base,
          dir.name,
          subEntries,
          token,
          request,
        );
      }
      return { services: [], skipped: 0 };
    } catch {
      return { services: [], skipped: 1 };
    }
  });
  const iconPromise = findRepoIcon(
    base,
    entries,
    token,
    request,
    fetchDirListing,
  );

  const [rootResult, subdirResults, icon] = await Promise.all([
    rootScanPromise,
    Promise.all(subdirPromises),
    iconPromise,
  ]);

  let skipped = rootResult.skipped;
  for (const name of rootResult.services) add(name);
  for (const sub of subdirResults) {
    skipped += sub.skipped;
    for (const name of sub.services) add(name);
  }
  return { links, icon, skipped };
}

async function importRepos(token, options = {}, request = fetch) {
  const limit = Number(options.limit) || 200;
  const scanLimit = Number(options.scanLimit) || 80;
  const maxInFlight = Math.max(
    1,
    Number(options.maxInFlight) || DEFAULT_MAX_IN_FLIGHT,
  );
  const limitRequest = createConcurrencyLimiter(maxInFlight);
  const boundedRequest = (url, init) => limitRequest(() => request(url, init));

  const emailPromise = (async () => {
    let found = "";
    try {
      const user = await apiJson(API_BASE + "/user", token, boundedRequest);
      if (user?.email) found = String(user.email).trim().toLowerCase();
    } catch {}
    if (!found) {
      try {
        const emails = await apiJson(
          API_BASE + "/user/emails",
          token,
          boundedRequest,
        );
        const primary = Array.isArray(emails)
          ? emails.find((e) => e.primary && e.verified) || emails[0]
          : null;
        if (primary?.email) found = String(primary.email).trim().toLowerCase();
      } catch {}
    }
    return found;
  })();

  // Paginate /user/repos (up to 3 pages of 100).
  const userReposPromise = (async () => {
    const collected = [];
    for (let p = 1; p <= 3; p++) {
      const rows = await apiJson(
        API_BASE +
          `/user/repos?per_page=100&page=${p}&sort=pushed&affiliation=owner,collaborator,organization_member`,
        token,
        boundedRequest,
      );
      if (!Array.isArray(rows)) {
        if (p === 1) throw failure("network");
        break;
      }
      collected.push(...rows);
      if (rows.length < 100) break;
    }
    return collected;
  })();

  // Also fetch repositories from GitHub App installations (private & org repos).
  const installationsPromise = (async () => {
    try {
      const instData = await apiJson(
        API_BASE + "/user/installations?per_page=100",
        token,
        boundedRequest,
      );
      const installations = Array.isArray(instData?.installations)
        ? instData.installations
        : [];
      const perInstRepos = await Promise.all(
        installations.map(async (inst) => {
          if (!inst?.id) return [];
          const repos = [];
          try {
            for (let p = 1; p <= 2; p++) {
              const res = await apiJson(
                API_BASE +
                  `/user/installations/${encodeURIComponent(inst.id)}/repositories?per_page=100&page=${p}`,
                token,
                boundedRequest,
              );
              const list = Array.isArray(res?.repositories)
                ? res.repositories
                : [];
              repos.push(...list);
              if (list.length < 100) break;
            }
          } catch {}
          return repos;
        }),
      );
      return {
        installCount: installations.length,
        repos: perInstRepos.flat(),
      };
    } catch {
      return { installCount: 0, repos: [] };
    }
  })();

  const [email, userRepos, installResult] = await Promise.all([
    emailPromise,
    userReposPromise,
    installationsPromise,
  ]);
  const installCount = installResult.installCount;

  const repoMap = new Map();
  const addRepo = (r) => {
    if (r && !r.archived && r.id != null && !repoMap.has(r.id))
      repoMap.set(r.id, r);
  };
  for (const r of userRepos) addRepo(r);
  for (const r of installResult.repos) addRepo(r);

  const active = [...repoMap.values()]
    .sort((a, b) =>
      String(b.pushed_at || "").localeCompare(String(a.pushed_at || "")),
    )
    .slice(0, limit);

  const projects = active.map((row) => ({
    id: id("GitHub", row.id),
    name: row.full_name || row.name,
    email,
    links: [
      {
        name: "GitHub",
        ...(row.owner?.login ? { account: "@" + row.owner.login } : {}),
      },
    ],
    sources: ["GitHub"],
  }));

  let skipped = 0;
  const toScan = active.slice(0, scanLimit);
  let cursor = 0;
  async function worker() {
    while (cursor < toScan.length) {
      const idx = cursor++;
      const res = await scanRepoManifests(toScan[idx], token, boundedRequest);
      projects[idx].links = res.links;
      if (res.icon) projects[idx].icon = res.icon;
      skipped += res.skipped;
    }
  }
  const workers = Array.from(
    { length: Math.min(6, toScan.length) },
    () => worker(),
  );
  await Promise.all(workers);
  return { projects, email, skipped, needsInstall: installCount === 0 };
}

module.exports = {
  client,
  startDeviceFlow,
  pollDeviceGrant,
  pollDeviceToken,
  refreshDeviceToken,
  importRepos,
};

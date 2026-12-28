const {
  app,
  BrowserWindow,
  ipcMain,
  dialog,
  shell,
  session,
  safeStorage,
  clipboard,
} = require("electron");
const { scan, importMail, names } = require("./discovery.cjs");
const { cloud, hosts, clouds, imap } = require("./connectors.cjs");
const github = require("./github.cjs");
const cloudOAuth = require("./cloud_oauth.cjs");
const fs = require("node:fs"),
  path = require("node:path"),
  crypto = require("node:crypto");
const { createWorkspaceStore } = require("./storage.cjs");
let win;
const html = path.join(__dirname, "index.html");
async function setup() {
  const dir = app.getPath("userData"),
    file = path.join(dir, "workspace.json"),
    seed = path.join(dir, "seed");
  let salt;
  try {
    salt = await fs.promises.readFile(seed);
  } catch (e) {
    if (e.code !== "ENOENT") throw e;
    salt = crypto.randomBytes(32);
    await fs.promises.writeFile(seed, salt, { mode: 0o600 });
  }
  const workspace = createWorkspaceStore(file);
  await workspace.init();
  let clientsConfig = {};
  try {
    clientsConfig = JSON.parse(
      await fs.promises.readFile(path.join(__dirname, "clients.json"), "utf8"),
    );
  } catch (e) {
    if (e.code !== "ENOENT") throw e;
  }
  function handle(name, fn) {
    ipcMain.handle(name, async (e, args) => {
      if (
        e.sender !== win.webContents ||
        e.senderFrame !== win.webContents.mainFrame
      )
        throw Error("Unexpected window");
      try {
        return await fn(args);
      } catch {
        return { error: true };
      }
    });
  }

  const read = () => workspace.read();
  const persist = (data) => workspace.persist(data);
  function send(channel, value) {
    if (win && !win.isDestroyed()) win.webContents.send(channel, value);
  }
  const { manager, vault } = require("./inbox.cjs");
  const { serviceManager } = require("./services.cjs");
  const inboxStore = vault(dir, safeStorage);
  const inbox = manager({
    store: inboxStore,
    clients: require("./identity.cjs").providers(process.env, clientsConfig),
    open: (url) => shell.openExternal(url),
    notify: (state) => send("accounts", state),
    deliver: (bills) => {
      const data = read();
      if (!data) throw Error();
      const fresh = missing(data, bills);
      const updated = [];
      for (const b of bills) {
        if (data.ignored.includes(b.id)) continue;
        const idx = data.bills.findIndex((x) => x.id === b.id);
        if (idx < 0 || data.bills[idx].approved) continue;
        const existing = data.bills[idx];
        const needsAmount = existing.amount == null && b.amount != null;
        const needsPeriod =
          existing.period === "once" && b.period && b.period !== "once";
        if (needsAmount || needsPeriod) {
          const nextBill = {
            ...existing,
            ...(needsAmount ? { amount: b.amount, currency: b.currency } : {}),
            ...(needsPeriod ? { period: b.period } : {}),
            ...(b.kind ? { kind: b.kind } : {}),
          };
          data.bills[idx] = nextBill;
          updated.push(nextBill);
        }
      }
      if (fresh.length || updated.length) {
        if (fresh.length) data.bills.unshift(...fresh);
        persist(data);
        send("incoming", [...fresh, ...updated]);
      }
    },
  });
  function missing(data, bills) {
    const known = new Set([...data.ignored, ...data.bills.map((b) => b.id)]);
    return bills.filter((b) => !known.has(b.id) && known.add(b.id));
  }
  const readClients = () => clientsConfig;
  const githubClientId = () => github.client(readClients(), process.env);
  const cloudOAuthProviders = () =>
    cloudOAuth.providers(readClients(), process.env);
  async function deliverProjects(result, source, email) {
    const { pathToFileURL } = require("node:url");
    const { empty, merge } = await import(
      pathToFileURL(path.join(__dirname, "src", "model.mjs")).href
    );
    const current = read() || empty();
    const next = merge(current, result, source, email || "");
    persist(next);
    send("projects", { result, source, email: email || "" });
  }
  const serviceStore = vault(dir, safeStorage, process.platform, "services.bin");
  const serviceMgr = serviceManager({
    store: serviceStore,
    deliver: deliverProjects,
    notify: (state) => send("services", state),
    githubClientId,
    cloudOAuthProviders,
    githubMod: github,
    cloudOAuthMod: cloudOAuth,
    cloudFn: cloud,
    clouds,
    scanFn: scan,
    salt,
    getFingerprints: () => read()?.storeFingerprints !== false,
  });
  let ghAbort = null;
  let cloudAbort = null;
  handle("load", () => ({
    names,
    clouds: Object.keys(clouds),
    hosts: Object.keys(hosts),
    inbox: inbox.status(),
    services: serviceMgr.status(),
    github: { enabled: Boolean(githubClientId()) },
    cloudOAuth: Object.keys(cloudOAuthProviders()),
    data: read(),
  }));
  handle("detect", require("./provider.cjs").detect);
  handle("connect", async ({ source, email }) => {
    try {
      return await inbox.connect(source, email?.trim().toLowerCase());
    } catch (e) {
      return {
        error:
          e.code === "mismatch"
            ? "This mailbox does not match your email. Select the same account in your browser."
            : e.code === "browser"
              ? "Unable to open the sign in window. Close other StackAtlas windows and try again."
              : e.code === "denied"
                ? "Access was denied or sign in was cancelled. Allow read-only mailbox access when prompted, or import exported email files."
                : e.code === "no_mail"
                  ? "No active mailbox was found with this provider. Check your mail provider or import exported email files."
                  : e.code === "rate_limited"
                    ? "Too many requests to the email provider. Wait a few minutes and try again."
                    : e.code === "locked"
                      ? "Secure storage is locked on this device. Unlock your system keychain and restart StackAtlas, or import email files."
                      : e.code === "busy"
                        ? "Another sign in or sync is already in progress. Wait a moment and try again."
                        : e.code === "cancelled"
                          ? "Sign in was cancelled or timed out."
                          : "Could not connect. Check your connection and allow mailbox reading when prompted.",
      };
    }
  });
  handle("account", (opts) => inbox.change(opts));
  handle("serviceAction", (opts) => serviceMgr.change(opts));
  handle("connectImap", async (args) => {
    try {
      return await inbox.connectImap(args);
    } catch (e) {
      return {
        error:
          e.code === "locked"
            ? "Secure storage is locked on this device. Unlock your system keychain and restart StackAtlas, or run a one-time scan."
            : e.code === "busy"
              ? "Another sync for this inbox is already in progress. Wait a moment and try again."
              : e.code === "denied"
                ? args?.source === "Gmail"
                  ? "Google rejected that App Password. Confirm 2-Step Verification is on, paste the 16-letter App Password, and try again."
                  : "Could not sign in with that App Password. Check the email address and password, then try again."
                : "Could not reach the mail server. Check your connection and try again.",
      };
    }
  });
  handle("connectService", async (args) => {
    try {
      return await serviceMgr.connectToken(args);
    } catch (e) {
      return {
        error:
          e.code === "locked"
            ? "Secure storage is locked on this device. Unlock your system keychain and restart StackAtlas, or import once without saving."
            : e.code === "busy"
              ? "Another sync for this service is already in progress. Wait a moment and try again."
              : e.code === "denied"
                ? "That token was rejected by " +
                  (args?.source || "the service") +
                  ". Check that it has read access and try again."
                : e.code === "rate_limited"
                  ? "Too many requests to " +
                    (args?.source || "the service") +
                    ". Wait a few minutes and try again."
                  : "Could not connect to " +
                    (args?.source || "the service") +
                    ". Check your connection and try again.",
      };
    }
  });
  handle("clear", (data) => {
    inbox.change({ action: "clear" });
    serviceMgr.change({ action: "clear" });
    persist(data);
    return true;
  });
  handle("save", (data) => {
    // Preserve messages that arrived while an older form or file picker was open.
    const extra = missing(data, read()?.bills.filter((b) => !b.approved) || []);
    data.bills.unshift(...extra);
    persist(data);
    if (extra.length) send("incoming", extra);
    return true;
  });
  app.on("browser-window-created", (_, window) =>
    window.webContents.once("did-finish-load", () => {
      inbox.tick();
      serviceMgr.tick();
    }),
  );
  setInterval(() => {
    inbox.tick();
    serviceMgr.tick();
  }, 5 * 60 * 1000).unref();
  handle("scan", async (args) => {
    const { filePaths } = await dialog.showOpenDialog(win, {
      title: "Choose a folder with projects",
      properties: ["openDirectory"],
    });
    if (filePaths.length) {
      const result = await scan(filePaths[0], salt, {
        fingerprints: args?.fingerprints !== false,
      });
      if (serviceMgr.status().secure) {
        serviceMgr.saveFolderConnection({ folderPath: filePaths[0], result });
      }
      return result;
    }
  });
  handle("mail", async (args) => {
    if (args.source === "Files") {
      const { filePaths } = await dialog.showOpenDialog(win, {
        properties: ["openFile", "multiSelections"],
        filters: [{ name: "Email exports", extensions: ["eml", "mbox"] }],
      });
      if (filePaths.length) return importMail(filePaths, args.email);
      return;
    }
    return imap(args);
  });
  const guides = Object.freeze({
    Gmail: "https://myaccount.google.com/apppasswords",
    iCloud: "https://account.apple.com/account/manage",
    Yahoo: "https://login.yahoo.com/myaccount/security/app-password",
    Fastmail: "https://app.fastmail.com/settings/security/tokens",
    AOL: "https://login.aol.com/myaccount/security/app-password",
    Zoho: "https://accounts.zoho.com/home#security/app_password",
    GitHubDevice: "https://github.com/login/device",
    GitHubInstall:
      "https://github.com/apps/stackatlas-desktop/installations/new",
    GitHubToken: "https://github.com/settings/personal-access-tokens/new",
    SupabaseToken: "https://supabase.com/dashboard/account/tokens",
    VercelToken: "https://vercel.com/account/settings/tokens",
    NetlifyToken:
      "https://app.netlify.com/user/applications#personal-access-tokens",
    OpenAIToken: "https://platform.openai.com/settings/organization/admin-keys",
    CloudflareToken: "https://dash.cloudflare.com/profile/api-tokens",
  });
  handle("guide", async (source) => {
    if (!Object.hasOwn(guides, source)) throw Error("Invalid guide");
    await shell.openExternal(guides[source]);
    return true;
  });
  handle("githubStart", async () => {
    const clientId = githubClientId();
    if (!clientId)
      return { error: "GitHub sign in is not configured in this build." };
    ghAbort?.abort();
    const ctrl = (ghAbort = new AbortController());
    const flow = await github.startDeviceFlow(clientId);
    clipboard.writeText(flow.userCode);
    await shell.openExternal(flow.verificationUri);
    send("github", {
      status: "pending",
      userCode: flow.userCode,
      verificationUri: flow.verificationUri,
    });
    (async () => {
      try {
        const grant = await github.pollDeviceGrant(
          clientId,
          flow.deviceCode,
          flow.intervalMs,
          flow.expiresAt,
          ctrl.signal,
        );
        if (ctrl.signal.aborted) return;
        send("github", { status: "scanning", userCode: flow.userCode });
        const result = await github.importRepos(grant.accessToken);
        if (ctrl.signal.aborted) return;
        await deliverProjects(result, "GitHub", result.email || "");
        if (serviceMgr.status().secure) {
          serviceMgr.saveOAuthConnection({
            source: "GitHub",
            authType: "github_device",
            token: grant.accessToken,
            refresh: grant.refreshToken,
            result,
          });
        }
        send("github", { status: "done", result });
      } catch (e) {
        if (ctrl.signal.aborted || e.code === "cancelled") return;
        send("github", {
          status: "error",
          error:
            e.code === "denied"
              ? "GitHub authorization was denied."
              : e.code === "expired"
                ? "GitHub sign in code expired. Try again."
                : "Could not finish importing from GitHub. Check your connection and try again.",
        });
      } finally {
        if (ghAbort === ctrl) ghAbort = null;
      }
    })();
    return { userCode: flow.userCode, verificationUri: flow.verificationUri };
  });
  handle("githubCancel", () => {
    ghAbort?.abort();
    ghAbort = null;
    send("github", { status: "idle" });
    return true;
  });
  handle("githubCopy", (code) => {
    if (typeof code === "string" && /^[A-Z0-9-]{4,20}$/.test(code))
      clipboard.writeText(code);
    return true;
  });
  handle("cloudConnect", async (source) => {
    const map = cloudOAuthProviders();
    if (!Object.hasOwn(map, source))
      return {
        error: source + " browser sign in is not configured in this build.",
      };
    cloudAbort?.abort();
    const ctrl = (cloudAbort = new AbortController());
    try {
      const grant = await cloudOAuth.authorizeGrant(
        map[source],
        (url) => shell.openExternal(url),
        fetch,
        ctrl.signal,
      );
      const result = await cloudOAuth.fetchOAuthProjects(
        source,
        grant.accessToken,
        fetch,
      );
      await deliverProjects(result, source, result.email || "");
      if (serviceMgr.status().secure) {
        serviceMgr.saveOAuthConnection({
          source,
          authType: "oauth",
          token: grant.accessToken,
          refresh: grant.refreshToken,
          result,
        });
      }
      return result;
    } catch (e) {
      return {
        error:
          e.code === "denied"
            ? source + " authorization was denied."
            : e.code === "browser"
              ? "Unable to open the sign in window. Close other StackAtlas windows and try again."
              : e.code === "cancelled"
                ? "Sign in was cancelled or timed out."
                : "Could not import projects from " +
                  source +
                  ". Check your connection and try again.",
      };
    } finally {
      if (cloudAbort === ctrl) cloudAbort = null;
    }
  });
  handle("cloudCancel", () => {
    cloudAbort?.abort();
    cloudAbort = null;
    return true;
  });
  handle("cloud", cloud);
  let flushDone = false;
  let flushing = null;
  app.on("before-quit", (e) => {
    if (flushDone) return;
    if (
      !workspace.hasPending() &&
      !inboxStore.hasPending() &&
      !serviceStore.hasPending()
    ) {
      return;
    }
    e.preventDefault();
    if (!flushing) {
      flushing = Promise.allSettled([
        workspace.flush(),
        inboxStore.flush(),
        serviceStore.flush(),
      ]).finally(() => {
        flushDone = true;
        app.quit();
      });
    }
  });
  session.defaultSession.setPermissionRequestHandler((_, __, cb) => cb(false));
}
function launch() {
  win = new BrowserWindow({
    width: 1370,
    height: 872,
    minWidth: 960,
    minHeight: 680,
    backgroundColor: "#F7F9F6",
    title: "StackAtlas",
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
    },
  });
  win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  win.webContents.on("will-navigate", (e) => e.preventDefault());
  win.loadFile(html);
}
if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on("second-instance", () => win?.focus());
  app.whenReady().then(async () => {
    await setup();
    launch();
  });
  app.on("window-all-closed", () => app.quit());
}

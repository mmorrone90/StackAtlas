const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");

const root = path.resolve(__dirname, "..");
const read = (p) => fs.readFileSync(path.join(root, p), "utf8");
const exists = (p) => fs.existsSync(path.join(root, p));

let passed = 0;
function check(name, fn) {
  fn();
  passed++;
  console.log("✓ " + name);
}

check(".gitignore excludes clients.json and local secrets", () => {
  const gi = read(".gitignore");
  assert.match(gi, /^clients\.json$/m);
});

check("no secrets or userData files tracked by git", () => {
  let files = [];
  try {
    const out = execFileSync("git", ["ls-files"], {
      cwd: root,
      encoding: "utf8",
    });
    files = out.split(/\r?\n/).filter(Boolean);
  } catch {
    console.log("  (git metadata unavailable, skipping git ls-files check)");
    return;
  }
  const forbidden = /(^|\/)(clients\.json|\.env(\..*)?|workspace\.json|accounts\.bin|services\.bin|seed)$/i;
  const leaked = files.filter((f) => forbidden.test(f));
  assert.deepEqual(leaked, [], "Tracked forbidden files: " + leaked.join(", "));
});

check("index.html enforces local-only CSP", () => {
  const html = read("index.html");
  assert.match(html, /connect-src 'none'/);
  assert.match(html, /object-src 'none'/);
  assert.match(html, /form-action 'none'/);
  assert.match(html, /default-src 'self'/);
});

check("main.cjs hardens Electron window isolation", () => {
  const main = read("main.cjs");
  assert.match(main, /sandbox:\s*true/);
  assert.match(main, /contextIsolation:\s*true/);
  assert.match(main, /nodeIntegration:\s*false/);
  assert.match(main, /setWindowOpenHandler/);
  assert.match(main, /will-navigate/);
  assert.match(main, /Object\.hasOwn\(guides,\s*source\)/);
  assert.match(main, /https:\/\/myaccount\.google\.com\/apppasswords/);
  assert.doesNotMatch(main, /guides\s*=\s*Object\.freeze\(\{[^}]*http:\/\//s);
});

check("github.cjs enforces GitHub HTTPS verification URI, redirect error, and never fetches real .env", () => {
  const gh = read("github.cjs");
  assert.match(gh, /startsWith\("https:\/\/github\.com\/"\)/);
  assert.match(gh, /redirect:\s*"error"/);
  assert.doesNotMatch(gh, /\\\.env\(\?\:/);
  assert.doesNotMatch(gh, /"\.env"|"\.env\.local"|"\.env\.production"/);
  assert.doesNotMatch(gh, /client_secret/);
});

check("cloud_oauth.cjs uses PKCE S256, state validation, loopback binding, and no client_secret", () => {
  const co = read("cloud_oauth.cjs");
  assert.match(co, /code_challenge_method:\s*"S256"/);
  assert.match(co, /url\.searchParams\.get\("state"\)\s*!==\s*state/);
  assert.match(co, /"127\.0\.0\.1"/);
  assert.match(co, /redirect:\s*"error"/);
  assert.doesNotMatch(co, /client_secret/);
});

check("identity.cjs and zoho.cjs use read-only scopes, PKCE S256, and state", () => {
  const identity = read("identity.cjs");
  const zoho = read("zoho.cjs");
  assert.match(identity, /gmail\.readonly/);
  assert.match(identity, /Mail\.Read/);
  assert.doesNotMatch(identity, /gmail\.(?:send|modify|compose)|Mail\.ReadWrite|Mail\.Send/i);
  assert.match(identity, /code_challenge_method:\s*"S256"/);
  assert.match(identity, /url\.searchParams\.get\("state"\)\s*!==\s*state/);
  assert.match(zoho, /ZohoMail\.accounts\.READ,ZohoMail\.messages\.READ/);
  assert.doesNotMatch(zoho, /CREATE|UPDATE|DELETE|SEND|WRITE/i);
  assert.match(zoho, /https:\/\/accounts\.zoho\.eu\//);
  assert.match(zoho, /https:\/\/mail\.zoho\.eu\//);
});

check("services.cjs and inbox.cjs never leak secrets in status()", () => {
  const svc = read("services.cjs");
  assert.doesNotMatch(svc, /client_secret/);
  const svcStatusBlock = svc.match(/function status\(\) \{[\s\S]*?\n  \}/)?.[0] || "";
  assert.ok(svcStatusBlock.length > 0, "services.cjs status() not found");
  assert.doesNotMatch(svcStatusBlock, /\btoken\b|\brefresh\b/);

  const inb = read("inbox.cjs");
  const inbStatusBlock = inb.match(/function status\(\) \{[\s\S]*?\n  \}/)?.[0] || "";
  assert.ok(inbStatusBlock.length > 0, "inbox.cjs status() not found");
  assert.doesNotMatch(inbStatusBlock, /\bpass\b|\brefresh\b/);
});

check("required legal, privacy, and release docs exist", () => {
  for (const file of [
    "LICENSE",
    "PRIVACY.md",
    "docs/privacy.html",
    "docs/Inter-LICENSE.txt",
    "docs/RELEASE_CHECKLIST.md",
  ]) {
    assert.ok(exists(file), "Missing required file: " + file);
  }
  const privacyHtml = read("docs/privacy.html");
  assert.match(privacyHtml, /default-src 'none'/);
  assert.doesNotMatch(privacyHtml, /<script/i);
});

check("no obvious OAuth secrets or operator emails in test/ or docs/", () => {
  const secretPatterns = [
    /GOCSPX-[A-Za-z0-9_-]{12,}/,
    /1000\.[A-Za-z0-9]{20,}/,
    /sk-[A-Za-z0-9_-]{24,}/,
    /ghp_[A-Za-z0-9]{20,}/,
    /vegalabs\.co\.uk/i,
  ];
  const scanDirs = ["test", "docs"];
  for (const dir of scanDirs) {
    for (const entry of fs.readdirSync(path.join(root, dir), {
      withFileTypes: true,
    })) {
      if (!entry.isFile() || !/\.(cjs|js|mjs|md|html|svg|txt)$/i.test(entry.name))
        continue;
      if (entry.name === "audit.cjs") continue;
      const content = read(path.join(dir, entry.name));
      for (const re of secretPatterns) {
        if (dir === "docs" && entry.name === "privacy.html" && re.source === "vegalabs\\.co\\.uk")
          continue;
        if (dir === "docs" && entry.name === "RELEASE_CHECKLIST.md" && re.source === "vegalabs\\.co\\.uk")
          continue;
        assert.doesNotMatch(
          content,
          re,
          `Potential secret or private domain (${re}) in ${dir}/${entry.name}`,
        );
      }
    }
  }
});

check("package.json enables macOS Hardened Runtime with minimal entitlements", () => {
  const pkg = JSON.parse(read("package.json"));
  const mac = pkg.build?.mac || {};
  assert.equal(mac.hardenedRuntime, true, "build.mac.hardenedRuntime must be true");
  assert.notEqual(mac.identity, "-", "build.mac.identity must not hardcode '-'");
  assert.equal(
    mac.entitlements,
    "build/entitlements.mac.plist",
    "build.mac.entitlements must point to build/entitlements.mac.plist",
  );
  assert.equal(
    mac.entitlementsInherit,
    "build/entitlements.mac.inherit.plist",
    "build.mac.entitlementsInherit must point to build/entitlements.mac.inherit.plist",
  );

  for (const plistPath of [
    "build/entitlements.mac.plist",
    "build/entitlements.mac.inherit.plist",
  ]) {
    assert.ok(exists(plistPath), "Missing entitlements file: " + plistPath);
    const plist = read(plistPath);
    assert.doesNotMatch(
      plist,
      /com\.apple\.security\.cs\.allow-dyld-environment-variables/,
      plistPath + " must omit com.apple.security.cs.allow-dyld-environment-variables",
    );
    assert.doesNotMatch(
      plist,
      /com\.apple\.security\.cs\.disable-library-validation/,
      plistPath + " must omit com.apple.security.cs.disable-library-validation",
    );
  }
});

if (process.env.APP_BUNDLE) {
  check("packaged APP_BUNDLE structure and clients.json audit", () => {
    const bundle = path.resolve(process.env.APP_BUNDLE);
    assert.ok(fs.existsSync(bundle), "APP_BUNDLE not found: " + bundle);
    const asar =
      bundle.endsWith(".app")
        ? path.join(bundle, "Contents", "Resources", "app.asar")
        : path.join(bundle, "resources", "app.asar");
    assert.ok(fs.existsSync(asar), "app.asar not found at " + asar);
    const raw = fs.readFileSync(asar);
    const headerLen = raw.readUInt32LE(12);
    const headerJson = raw.subarray(16, 16 + headerLen).toString("utf8");
    const hasClients = /"clients\.json"/.test(headerJson);
    assert.ok(/"main\.cjs"/.test(headerJson), "main.cjs missing from app.asar");
    assert.ok(/"services\.cjs"/.test(headerJson), "services.cjs missing from app.asar");
    assert.ok(/"model\.mjs"/.test(headerJson), "src/model.mjs missing from app.asar");
    assert.ok(/"index\.html"/.test(headerJson), "index.html missing from app.asar");
    assert.ok(/"dist"/.test(headerJson), "dist missing from app.asar");
    console.log("  app.asar embeds clients.json:", hasClients);
    if (process.env.REQUIRE_PUBLIC_CLEAN === "1") {
      assert.equal(
        hasClients,
        false,
        "Public clean build must not embed clients.json",
      );
    }
  });
}

console.log(`Audit passed (${passed} checks).`);

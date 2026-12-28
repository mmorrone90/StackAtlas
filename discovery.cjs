const fs = require("node:fs/promises"),
  fsSync = require("node:fs"),
  path = require("node:path"),
  crypto = require("node:crypto");
const mailparser = require("mailparser");
const id = (...parts) =>
  crypto
    .createHash("sha256")
    .update(JSON.stringify(parts))
    .digest("hex")
    .slice(0, 32);
const providers = {
  OpenAI: "openai.com chatgpt.com",
  Anthropic: "anthropic.com claude.ai claude.com",
  Supabase: "supabase.com supabase.io",
  Vercel: "vercel.com",
  GitHub: "github.com",
  Stripe: "stripe.com",
  Resend: "resend.com",
  Railway: "railway.com railway.app",
  Cloudflare: "cloudflare.com",
  AWS: "amazonaws.com aws.amazon.com",
  "Google Cloud": "cloud.google.com googlecloud.com",
  Firebase: "firebase.com firebaseapp.com",
  Gemini: "ai.google.dev",
  Netlify: "netlify.com",
  DigitalOcean: "digitalocean.com",
  Render: "render.com",
  ElevenLabs: "elevenlabs.io",
  Replicate: "replicate.com",
  Shopify: "shopify.com",
  Neon: "neon.tech",
  Clerk: "clerk.com clerk.dev",
  PostHog: "posthog.com",
  Twilio: "twilio.com",
  SendGrid: "sendgrid.com sendgrid.net",
  OpenRouter: "openrouter.ai",
  Mistral: "mistral.ai",
  Groq: "groq.com",
  Pinecone: "pinecone.io",
  Sentry: "sentry.io",
  Replit: "replit.com",
  Lovable: "lovable.dev",
  Cursor: "cursor.com cursor.sh",
  Figma: "figma.com",
  Notion: "notion.so notion.com",
  Canva: "canva.com",
  Namecheap: "namecheap.com",
  GoDaddy: "godaddy.com",
  MongoDB: "mongodb.com",
  PlanetScale: "planetscale.com",
  Mailgun: "mailgun.com",
  Paddle: "paddle.com",
  Docker: "docker.com",
  Linear: "linear.app",
  Algolia: "algolia.com",
  Upstash: "upstash.com",
  "Hugging Face": "huggingface.co",
  Mapbox: "mapbox.com",
  Heroku: "heroku.com",
  Datadog: "datadoghq.com",
  Brevo: "brevo.com",
};
const names = Object.keys(providers);
const norm = (s) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
const normalizedProviders = names.map((name) => [name, norm(name)]);
const providerByDomain = new Map();
for (const name of names) {
  for (const d of providers[name].split(" ")) {
    if (!providerByDomain.has(d)) providerByDomain.set(d, name);
  }
}
const lowerProviderNames = names.map((name) => [name, name.toLowerCase()]);
function service(s) {
  const v = norm(
    String(s || "").replace(
      /^(?:NEXT_PUBLIC_|VITE_|REACT_APP_|EXPO_PUBLIC_|PUBLIC_)/i,
      "",
    ),
  );
  if (!v) return null;
  for (let i = 0; i < normalizedProviders.length; i++) {
    if (v.startsWith(normalizedProviders[i][1]))
      return normalizedProviders[i][0];
  }
  return /^claude/.test(v)
    ? "Anthropic"
    : /^google(genai|generativeai)/.test(v)
      ? "Gemini"
      : null;
}
const ICON_CANDIDATES = [
  "icon.svg",
  "icon.png",
  "favicon.svg",
  "favicon.png",
  "public/favicon.svg",
  "public/favicon.png",
  "public/icon.svg",
  "public/icon.png",
  "public/logo.svg",
  "public/logo.png",
  "app/icon.svg",
  "app/icon.png",
  "src/app/icon.svg",
  "src/app/icon.png",
  "build/icon.png",
  "assets/icon.png",
  "assets/logo.png",
  "favicon.ico",
];
const ICON_MIME = {
  svg: "image/svg+xml",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
  ico: "image/x-icon",
};
const ICON_CANDIDATE_PARTS = ICON_CANDIDATES.map((rel) => {
  const segments = rel.split("/");
  const ext = path.extname(rel).slice(1).toLowerCase();
  return {
    rel,
    segments,
    top: segments[0],
    isRoot: segments.length === 1,
    mime: ICON_MIME[ext],
  };
});
const SCAN_CONCURRENCY = 12;
const MANIFEST_RE =
  /^(?:\.env(?:\.[\w.-]+)?|package\.json|pyproject\.toml|requirements\.txt|Cargo\.toml|go\.mod|vercel\.json|netlify\.toml|firebase\.json|railway\.json|pubspec\.yaml|composer\.json)$/;
const EXCLUDED_MANIFEST_RE = /\.(example|sample|template|bak)$/;
const EXCLUDED_DIR_RE =
  /^(\.|node_modules$|build$|target$|dist$|vendor$|venv$|coverage$|Pods$|__pycache__$|Library$)/;
function createLimiter(max) {
  let active = 0;
  const waiters = [];
  return async (fn) => {
    if (active >= max) {
      await new Promise((resolve) => waiters.push(resolve));
    }
    active++;
    try {
      return await fn();
    } finally {
      active--;
      if (waiters.length > 0) waiters.shift()();
    }
  };
}
function stripInlineComment(raw) {
  let pos = 0;
  while ((pos = raw.indexOf("#", pos)) !== -1) {
    if (pos > 0 && /\s/.test(raw[pos - 1])) return raw.slice(0, pos);
    pos++;
  }
  return raw;
}
async function findLocalIcon(dir, entries, limit) {
  let candidates = ICON_CANDIDATE_PARTS;
  if (Array.isArray(entries)) {
    const entryMap = new Map();
    for (const entry of entries) entryMap.set(entry.name, entry);
    candidates = ICON_CANDIDATE_PARTS.filter((c) => {
      if (!c.mime) return false;
      const entry = entryMap.get(c.top);
      if (!entry) return false;
      return c.isRoot ? entry.isFile() : entry.isDirectory();
    });
  } else {
    candidates = ICON_CANDIDATE_PARTS.filter((c) => Boolean(c.mime));
  }
  if (candidates.length === 0) return "";
  const run = limit || ((fn) => fn());
  let realDir;
  try {
    realDir = await run(() => fs.realpath(dir));
  } catch {
    return "";
  }
  const openFlags =
    fsSync.constants.O_RDONLY | (fsSync.constants.O_NOFOLLOW || 0);
  const results = await Promise.all(
    candidates.map(async (c) => {
      try {
        let cur = dir;
        for (let i = 0; i < c.segments.length; i++) {
          cur = path.join(cur, c.segments[i]);
          const segStat = await run(() => fs.lstat(cur));
          if (i < c.segments.length - 1) {
            if (!segStat.isDirectory()) return "";
          } else {
            if (!segStat.isFile() || segStat.size <= 0 || segStat.size > 49152)
              return "";
          }
        }
        const realFull = await run(() => fs.realpath(cur));
        const relPath = path.relative(realDir, realFull);
        if (
          !relPath ||
          relPath === ".." ||
          relPath.startsWith(".." + path.sep) ||
          path.isAbsolute(relPath)
        ) {
          return "";
        }
        const buf = await run(async () => {
          const fh = await fs.open(realFull, openFlags);
          try {
            const st = await fh.stat();
            if (!st.isFile() || st.size <= 0 || st.size > 49152) return null;
            return await fh.readFile();
          } finally {
            await fh.close();
          }
        });
        if (!buf || buf.length <= 0 || buf.length > 49152) return "";
        return "data:" + c.mime + ";base64," + buf.toString("base64");
      } catch {
        return "";
      }
    }),
  );
  for (const r of results) {
    if (r) return r;
  }
  return "";
}
async function scan(root, salt, options = {}) {
  const useFingerprints = options.fingerprints !== false;
  const limit = createLimiter(SCAN_CONCURRENCY);
  let left = 6000,
    skipped = 0,
    files = 0;
  const foundProjects = [];
  const queue = [];
  if (--left < 0) {
    skipped++;
  } else {
    queue.push({ dir: root, depth: 0 });
  }
  let idx = 0,
    active = 0;
  await new Promise((resolve) => {
    const pump = () => {
      while (active < SCAN_CONCURRENCY && idx < queue.length) {
        const item = queue[idx++];
        active++;
        processDir(item.dir, item.depth)
          .catch(() => {
            skipped++;
          })
          .finally(() => {
            active--;
            if (idx < queue.length) pump();
            else if (active === 0) resolve();
          });
      }
      if (active === 0 && idx >= queue.length) resolve();
    };
    async function processDir(dir, depth) {
      let list;
      try {
        list = await limit(() => fs.readdir(dir, { withFileTypes: true }));
      } catch {
        skipped++;
        return;
      }
      for (const d of list) {
        if (d.isDirectory() && !EXCLUDED_DIR_RE.test(d.name)) {
          if (depth + 1 > 11) {
            skipped++;
            continue;
          }
          if (left <= 0) {
            skipped++;
            break;
          }
          left--;
          queue.push({ dir: path.join(dir, d.name), depth: depth + 1 });
        }
      }
      pump();
      const manifestEntries = [];
      for (const entry of list) {
        if (!entry.isFile()) continue;
        const f = entry.name;
        if (!MANIFEST_RE.test(f) || EXCLUDED_MANIFEST_RE.test(f)) continue;
        manifestEntries.push(f);
      }
      if (manifestEntries.length === 0) return;
      const [manifestResults, icon] = await Promise.all([
        Promise.all(
          manifestEntries.map(async (f) => {
            try {
              if (files >= 2500) {
                skipped++;
                return null;
              }
              const file = path.join(dir, f);
              const st = await limit(() => fs.lstat(file));
              if (st.size > 524288 || files >= 2500) {
                skipped++;
                return null;
              }
              files++;
              const data = await limit(() => fs.readFile(file, "utf8"));
              const entryLinks = [];
              let entryEmail = "";
              if (f.startsWith(".env")) {
                for (const line of data.split(/\r?\n/)) {
                  const m = line.match(/^\s*(?:export\s+)?([\w]+)\s*=\s*(.*)$/);
                  if (!m) continue;
                  const key = m[1],
                    v = stripInlineComment(m[2])
                      .trim()
                      .replace(/^(['"])(.*)\1$/, "$2");
                  if (
                    /^(?:BILLING|ACCOUNT|PROJECT)_EMAIL$/i.test(key) &&
                    /^\S+@\S+\.\S+$/.test(v)
                  )
                    entryEmail = v;
                  const tag =
                    useFingerprints &&
                    /(key|token|secret|password)/i.test(key) &&
                    v.length >= 14 &&
                    !/example|placeholder|your[_-]|\$|xxxx|changeme/i.test(v)
                      ? crypto.createHmac("sha256", salt).update(v).digest("hex")
                      : undefined;
                  entryLinks.push([service(key), tag]);
                }
              } else if (f === "package.json") {
                const pkg = JSON.parse(data);
                for (const dep of Object.keys({
                  ...pkg.dependencies,
                  ...pkg.devDependencies,
                }))
                  entryLinks.push([service(dep), undefined]);
              } else {
                entryLinks.push([service(f), undefined]);
                for (const line of data.split("\n"))
                  entryLinks.push([
                    service(line.trim().split(/[ =:@]/)[0]),
                    undefined,
                  ]);
              }
              return { entryLinks, entryEmail };
            } catch {
              skipped++;
              return null;
            }
          }),
        ),
        findLocalIcon(dir, list, limit),
      ]);
      const links = [],
        add = (name, tag) => {
          if (name && !links.some((l) => l.name === name && l.tag === tag))
            links.push({ name, tag });
        };
      let email = "";
      for (const res of manifestResults) {
        if (!res) continue;
        if (res.entryEmail) email = res.entryEmail;
        for (const [name, tag] of res.entryLinks) add(name, tag);
      }
      foundProjects.push({
        dir,
        project: {
          id: id(dir),
          name: path.basename(dir),
          links,
          email,
          ...(icon ? { icon } : {}),
        },
      });
    }
    pump();
  });
  foundProjects.sort((a, b) => (a.dir < b.dir ? -1 : a.dir > b.dir ? 1 : 0));
  return { projects: foundProjects.map((p) => p.project), skipped };
}
const { classify, receiptSubject } = require("./classify.cjs");
const MAX_HTML_LEN = 250000;
const BLOCK_TAGS = new Set([
  "br",
  "p",
  "div",
  "tr",
  "li",
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "section",
  "header",
  "footer",
  "table",
]);
function stripHtml(html) {
  const src = String(html || "").slice(0, MAX_HTML_LEN);
  const lowerSrc = src.toLowerCase();
  const len = src.length;
  const out = [];
  let i = 0;
  let noMoreScriptClose = false;
  let noMoreStyleClose = false;
  let noMoreCommentClose = false;
  while (i < len) {
    const lt = src.indexOf("<", i);
    if (lt === -1) {
      out.push(src.slice(i));
      break;
    }
    if (lt > i) out.push(src.slice(i, lt));
    if (src.startsWith("<!--", lt)) {
      if (!noMoreCommentClose) {
        const end = src.indexOf("-->", lt + 4);
        if (end !== -1) {
          out.push(" ");
          i = end + 3;
          continue;
        }
        noMoreCommentClose = true;
      }
      out.push(" ");
      i = lt + 4;
      continue;
    }
    let j = lt + 1;
    let quote = 0;
    let foundGt = false;
    let hitNestedLt = false;
    while (j < len) {
      const ch = src.charCodeAt(j);
      if (quote) {
        if (ch === quote) quote = 0;
      } else if (ch === 34 || ch === 39) {
        quote = ch;
      } else if (ch === 62) {
        foundGt = true;
        break;
      } else if (ch === 60) {
        hitNestedLt = true;
        break;
      }
      j++;
    }
    if (hitNestedLt) {
      out.push(src.slice(lt, j));
      i = j;
      continue;
    }
    if (!foundGt) {
      out.push(src.slice(lt));
      break;
    }
    let k = lt + 1;
    let isClose = false;
    if (k < j && src.charCodeAt(k) === 47) {
      isClose = true;
      k++;
    }
    const nameStart = k;
    while (k < j) {
      const c = src.charCodeAt(k);
      if (
        (c >= 65 && c <= 90) ||
        (c >= 97 && c <= 122) ||
        (c >= 48 && c <= 57)
      ) {
        k++;
      } else {
        break;
      }
    }
    const tagName = lowerSrc.slice(nameStart, k);
    if (!isClose && (tagName === "script" || tagName === "style")) {
      const isScript = tagName === "script";
      const exhausted = isScript ? noMoreScriptClose : noMoreStyleClose;
      if (!exhausted) {
        const closeToken = isScript ? "</script" : "</style";
        const closeIdx = lowerSrc.indexOf(closeToken, j + 1);
        if (closeIdx !== -1) {
          const closeEnd = src.indexOf(">", closeIdx + closeToken.length);
          out.push(" ");
          i = closeEnd === -1 ? len : closeEnd + 1;
          continue;
        }
        if (isScript) noMoreScriptClose = true;
        else noMoreStyleClose = true;
      }
      out.push(" ");
      i = j + 1;
      continue;
    }
    out.push(BLOCK_TAGS.has(tagName) ? "\n" : " ");
    i = j + 1;
  }
  return out
    .join("")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&euro;|&#8364;|&#x20ac;/gi, "€")
    .replace(/&pound;|&#163;|&#xa3;/gi, "£")
    .replace(/&yen;|&#165;|&#xa5;/gi, "¥")
    .replace(/&#8377;|&#x20b9;/gi, "₹")
    .replace(/&#36;|&#x24;/gi, "$")
    .replace(/&#(\d+);/g, (_, n) => {
      const code = Number(n);
      return Number.isFinite(code) && code > 0 && code < 0x110000
        ? String.fromCodePoint(code)
        : " ";
    })
    .split(/\r?\n/)
    .map((line) => line.replace(/\s+/g, " ").trim())
    .filter(Boolean)
    .join("\n");
}
const currencySymbols = {
  $: "USD",
  US$: "USD",
  CA$: "CAD",
  C$: "CAD",
  AU$: "AUD",
  A$: "AUD",
  NZ$: "NZD",
  R$: "BRL",
  MX$: "MXN",
  HK$: "HKD",
  S$: "SGD",
  "€": "EUR",
  "£": "GBP",
  "¥": "JPY",
  "₹": "INR",
};
const isoCodes =
  "USD|EUR|GBP|CAD|AUD|INR|BRL|JPY|CHF|NZD|SEK|PLN|MXN|NOK|DKK|SGD|HKD|KRW|ZAR|TRY|CZK|HUF|ILS|AED";
const prefixSymbols = "US\\$|CA\\$|C\\$|AU\\$|A\\$|NZ\\$|R\\$|MX\\$|HK\\$|S\\$";
const bareSymbols = "(?<![A-Z])\\$|€|£|¥|₹";
const amountPattern = new RegExp(
  `(${prefixSymbols}|\\b(?:${isoCodes})\\b|${bareSymbols})[ \\t\\u00a0]{0,4}([0-9][0-9.,]{0,20})|(?<![0-9.,])([0-9][0-9.,]{0,20})[ \\t\\u00a0]{0,4}(${prefixSymbols}|\\b(?:${isoCodes})\\b|€|£|¥|₹)`,
  "gi",
);
function extractPrices(str) {
  return [...String(str || "").matchAll(amountPattern)]
    .map((m) => {
      const sym = (m[1] || m[4]).toUpperCase(),
        currency = currencySymbols[sym] || sym;
      let num = (m[2] || m[3]).replace(/[.,]$/, "");
      num = /,\d{2}$/.test(num)
        ? num.replaceAll(".", "").replace(",", ".")
        : num.replaceAll(",", "");
      return { currency, amount: Number(num) };
    })
    .filter((p) => Number.isFinite(p.amount));
}
const nonTotalLineRe =
  /\b(?:sub[\s-]?total|tax|vat|gst|discount|credit\s+applied|previous\s+balance)\b/i;
const totalLineRe =
  /\b(?:amount\s+paid|total\s+paid|grand\s+total|total\s+charged|amount\s+charged|you(?:'ve| have)?\s+paid|invoice\s+total|order\s+total|total\s+due|balance\s+due|totale|importo\s+pagato|montant\s+pay[ée]|gesamtbetrag|total\s+a\s+pagar)\b|^\s*total\s*[:\-]?\s*/i;
function singlePrice(list) {
  return new Set(list.map((p) => JSON.stringify(p))).size === 1 ? list[0] : null;
}
const MAX_SUBJECT_LEN = 1000;
const MAX_HEADER_SCAN_BYTES = 65536;
const MAIL_CONCURRENCY = 6;
const MAX_MBOX_FILE_BYTES = 80 * 1024 * 1024;
const MAX_MESSAGE_BYTES = 2000000;
const MAX_IMPORT_MESSAGES = 4000;
const CRLF_CRLF = Buffer.from("\r\n\r\n");
const LF_LF = Buffer.from("\n\n");
function decodeRfc2047(str) {
  let ok = true;
  const collapsed = str.replace(/\?=[ \t]+=\?/g, "?==?");
  const decoded = collapsed.replace(
    /=\?([^?\s]+)\?([bqBQ])\?([^?\s]*)\?=/g,
    (full, charset, enc, text) => {
      try {
        let bytes;
        if (enc === "B" || enc === "b") {
          bytes = Buffer.from(text, "base64");
        } else {
          const arr = [];
          for (let i = 0; i < text.length; i++) {
            const ch = text[i];
            if (ch === "_") {
              arr.push(0x20);
            } else if (ch === "=" && i + 2 < text.length) {
              const hex = Number.parseInt(text.slice(i + 1, i + 3), 16);
              if (Number.isNaN(hex)) {
                ok = false;
                return full;
              }
              arr.push(hex);
              i += 2;
            } else {
              arr.push(text.charCodeAt(i) & 0xff);
            }
          }
          bytes = Buffer.from(arr);
        }
        return new TextDecoder(charset.toLowerCase()).decode(bytes);
      } catch {
        ok = false;
        return full;
      }
    },
  );
  if (!ok || decoded.includes("=?")) return { ok: false, value: decoded };
  return { ok: true, value: decoded };
}
function extractRawSubject(source) {
  let headerText;
  if (Buffer.isBuffer(source)) {
    const slice =
      source.length > MAX_HEADER_SCAN_BYTES
        ? source.subarray(0, MAX_HEADER_SCAN_BYTES)
        : source;
    const i1 = slice.indexOf(CRLF_CRLF);
    const i2 = slice.indexOf(LF_LF);
    let end = slice.length;
    if (i1 !== -1 && (i2 === -1 || i1 < i2)) end = i1;
    else if (i2 !== -1) end = i2;
    headerText = slice.subarray(0, end).toString("utf8");
  } else if (typeof source === "string") {
    const slice =
      source.length > MAX_HEADER_SCAN_BYTES
        ? source.slice(0, MAX_HEADER_SCAN_BYTES)
        : source;
    const i1 = slice.indexOf("\r\n\r\n");
    const i2 = slice.indexOf("\n\n");
    let end = slice.length;
    if (i1 !== -1 && (i2 === -1 || i1 < i2)) end = i1;
    else if (i2 !== -1) end = i2;
    headerText = slice.slice(0, end);
  } else {
    return null;
  }
  const lines = headerText.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (/^subject\s*:/i.test(line)) {
      let value = line.slice(line.indexOf(":") + 1).trim();
      const cap = 4096;
      while (
        i + 1 < lines.length &&
        (lines[i + 1].startsWith(" ") || lines[i + 1].startsWith("\t"))
      ) {
        i++;
        if (value.length < cap) {
          value += " " + lines[i].trim();
        }
      }
      return value;
    }
  }
  return "";
}
function mightBeReceipt(source) {
  const rawSubject = extractRawSubject(source);
  if (rawSubject === null) return true;
  if (!rawSubject) return false;
  if (rawSubject.includes("=?")) {
    const decoded = decodeRfc2047(rawSubject);
    if (!decoded.ok) return true;
    return receiptSubject.test(decoded.value.slice(0, MAX_SUBJECT_LEN));
  }
  return receiptSubject.test(rawSubject.slice(0, MAX_SUBJECT_LEN));
}
function providerFromDomain(domain) {
  if (!domain || domain.endsWith(".")) return undefined;
  let candidate = domain;
  while (candidate) {
    const match = providerByDomain.get(candidate);
    if (match) return match;
    const dot = candidate.indexOf(".");
    if (dot === -1) break;
    candidate = candidate.slice(dot + 1);
  }
  return undefined;
}
async function bill(source, account = "") {
  if (!mightBeReceipt(source)) return;
  const msg = await mailparser.simpleParser(source, {
    skipImageLinks: true,
    skipTextToHtml: true,
    maxHtmlLengthToParse: 250000,
  });
  const subject = (msg.subject || "").slice(0, MAX_SUBJECT_LEN),
    from = msg.from?.value?.[0]?.address?.toLowerCase() || "",
    domain = from.split("@")[1] || "";
  if (!receiptSubject.test(subject)) return;
  let provider = providerFromDomain(domain);
  if (!provider) {
    if (/\b(?:claude|anthropic)\b/i.test(subject)) provider = "Anthropic";
    else if (/\b(?:chatgpt|openai)\b/i.test(subject)) provider = "OpenAI";
    else {
      const lowerSubject = subject.toLowerCase();
      for (let i = 0; i < lowerProviderNames.length; i++) {
        if (lowerSubject.includes(lowerProviderNames[i][1])) {
          provider = lowerProviderNames[i][0];
          break;
        }
      }
    }
  }
  if (!provider) return;
  const bodyText = (msg.text || "").trim() ? msg.text : stripHtml(msg.html || "");
  const kind = classify(subject, bodyText);
  const info = ["trial", "signup", "notice"].includes(kind);
  const text = (subject + "\n" + bodyText).slice(0, 30000);
  const labeledTotals = [];
  for (const line of text.split(/\r?\n/)) {
    if (nonTotalLineRe.test(line) || !totalLineRe.test(line)) continue;
    const found = extractPrices(line);
    if (found.length === 1) labeledTotals.push(found[0]);
  }
  const price =
    singlePrice(labeledTotals) || singlePrice(extractPrices(text)) || {};
  const email = (account || msg.to?.value?.[0]?.address || "").toLowerCase();
  return {
    id: id(email, msg.messageId || id(from, subject, msg.date)),
    provider,
    email,
    date: msg.date?.toISOString().slice(0, 10) || "",
    kind,
    ...(!info ? price : {}),
    period:
      kind === "subscription"
        ? /\b(?:annual(?:ly)?|yearly|per year|annuale|annuel(?:le)?|jährlich|anual|jaarlijks)\b|\/(?:yr|year)\b/i.test(
            text,
          )
          ? "year"
          : /\b(?:monthly|per month|mensile|mensuel(?:le)?|monatlich|mensual|mensal|maandelijks)\b|\/(?:mo|month)\b/i.test(
                text,
              )
            ? "month"
            : "once"
        : "once",
    projectIds: [],
    approved: false,
  };
}
function isMboxSeparator(line) {
  if (line.length < 7) return false;
  if (
    line[0] !== 0x46 ||
    line[1] !== 0x72 ||
    line[2] !== 0x6f ||
    line[3] !== 0x6d ||
    line[4] !== 0x20
  )
    return false;
  let end = line.length;
  if (line[end - 1] === 0x0a) end--;
  else return false;
  if (end > 5 && line[end - 1] === 0x0d) end--;
  return end > 5;
}
function hasNonWhitespace(buf) {
  for (let i = 0; i < buf.length; i++) {
    const b = buf[i];
    if (
      b !== 0x20 &&
      b !== 0x09 &&
      b !== 0x0d &&
      b !== 0x0a &&
      b !== 0x0c &&
      b !== 0x0b
    )
      return true;
  }
  return false;
}
async function importMail(paths, account) {
  const bills = [];
  let skipped = 0,
    total = 0;
  for (const file of paths) {
    try {
      const stat = await fs.stat(file);
      if (!stat.isFile() || stat.size > MAX_MBOX_FILE_BYTES) {
        skipped++;
        continue;
      }
      const inFlight = new Set();
      const ordered = [];
      let scheduled = 0;
      let stoppedEarly = false;
      let msgChunks = [];
      let msgSize = 0;
      let msgHasNonWs = false;
      let msgOversized = false;
      const appendLine = (line) => {
        if (!msgHasNonWs && hasNonWhitespace(line)) msgHasNonWs = true;
        msgSize += line.length;
        if (!msgOversized) {
          if (msgSize > MAX_MESSAGE_BYTES) {
            msgOversized = true;
            msgChunks = [];
          } else {
            msgChunks.push(Buffer.from(line));
          }
        }
      };
      const flushMessage = async () => {
        const hadContent = msgHasNonWs;
        const wasOversized = msgOversized;
        const chunks = msgChunks;
        const size = msgSize;
        msgChunks = [];
        msgSize = 0;
        msgHasNonWs = false;
        msgOversized = false;
        if (!hadContent) return true;
        if (++total > MAX_IMPORT_MESSAGES) {
          stoppedEarly = true;
          return false;
        }
        if (wasOversized) {
          skipped++;
          return true;
        }
        const msgBuf =
          chunks.length === 1 ? chunks[0] : Buffer.concat(chunks, size);
        if (!mightBeReceipt(msgBuf)) return true;
        const slot = scheduled++;
        const p = bill(msgBuf, account)
          .then((b) => {
            if (b) ordered[slot] = b;
          })
          .catch(() => {
            skipped++;
          })
          .finally(() => {
            inFlight.delete(p);
          });
        inFlight.add(p);
        if (inFlight.size >= MAIL_CONCURRENCY) {
          await Promise.race(inFlight);
        }
        return true;
      };
      const stream = fsSync.createReadStream(file);
      let carry = Buffer.alloc(0);
      try {
        for await (const chunk of stream) {
          const buf =
            carry.length > 0 ? Buffer.concat([carry, chunk]) : chunk;
          let pos = 0;
          let nl;
          while ((nl = buf.indexOf(0x0a, pos)) !== -1) {
            const line = buf.subarray(pos, nl + 1);
            pos = nl + 1;
            if (isMboxSeparator(line)) {
              const keepGoing = await flushMessage();
              if (!keepGoing) break;
            } else {
              appendLine(line);
            }
          }
          if (stoppedEarly) break;
          carry =
            pos < buf.length ? Buffer.from(buf.subarray(pos)) : Buffer.alloc(0);
          if (carry.length > MAX_MESSAGE_BYTES) {
            appendLine(carry);
            carry = Buffer.alloc(0);
          }
        }
        if (!stoppedEarly) {
          if (carry.length > 0) appendLine(carry);
          await flushMessage();
        }
      } finally {
        stream.destroy();
      }
      if (inFlight.size > 0) await Promise.all(inFlight);
      for (let i = 0; i < ordered.length; i++) {
        if (ordered[i]) bills.push(ordered[i]);
      }
      if (stoppedEarly) return { bills, skipped: skipped + 1 };
    } catch {
      skipped++;
    }
  }
  return { bills, skipped };
}
module.exports = { names, service, scan, bill, importMail, receiptSubject, id };

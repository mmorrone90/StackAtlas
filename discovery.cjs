const fs = require("node:fs/promises"),
  path = require("node:path"),
  crypto = require("node:crypto");
const { simpleParser } = require("mailparser");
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
function service(s) {
  const v = norm(
    s.replace(/^(?:NEXT_PUBLIC_|VITE_|REACT_APP_|EXPO_PUBLIC_|PUBLIC_)/i, ""),
  );
  return (
    names.find((n) => v.startsWith(norm(n))) ||
    (/^claude/.test(v)
      ? "Anthropic"
      : /^google(genai|generativeai)/.test(v)
        ? "Gemini"
        : null)
  );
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
async function findLocalIcon(dir) {
  for (const rel of ICON_CANDIDATES) {
    try {
      const full = path.join(dir, rel);
      const st = await fs.lstat(full);
      if (!st.isFile() || st.size <= 0 || st.size > 49152) continue;
      const ext = path.extname(rel).slice(1).toLowerCase();
      const mime = ICON_MIME[ext];
      if (!mime) continue;
      const buf = await fs.readFile(full);
      return "data:" + mime + ";base64," + buf.toString("base64");
    } catch {}
  }
  return "";
}
async function scan(root, salt, options = {}) {
  const useFingerprints = options.fingerprints !== false;
  let left = 6000,
    skipped = 0,
    files = 0;
  const projects = [];
  async function walk(dir, depth) {
    if (depth > 11 || --left < 0) {
      skipped++;
      return;
    }
    let list;
    try {
      list = await fs.readdir(dir, { withFileTypes: true });
    } catch {
      skipped++;
      return;
    }
    const links = [],
      add = (name, tag) => {
        if (name && !links.some((l) => l.name === name && l.tag === tag))
          links.push({ name, tag });
      };
    let found = false,
      email = "";
    for (const entry of list) {
      if (!entry.isFile()) continue;
      const f = entry.name;
      if (
        !/^(?:\.env(?:\.[\w.-]+)?|package\.json|pyproject\.toml|requirements\.txt|Cargo\.toml|go\.mod|vercel\.json|netlify\.toml|firebase\.json|railway\.json|pubspec\.yaml|composer\.json)$/.test(
          f,
        ) ||
        /\.(example|sample|template|bak)$/.test(f)
      )
        continue;
      found = true;
      try {
        const file = path.join(dir, f);
        if ((await fs.lstat(file)).size > 524288 || ++files > 2500) {
          skipped++;
          continue;
        }
        const data = await fs.readFile(file, "utf8");
        if (f.startsWith(".env")) {
          for (const line of data.split(/\r?\n/)) {
            const m = line.match(/^\s*(?:export\s+)?([\w]+)\s*=\s*(.*)$/);
            if (!m) continue;
            const key = m[1],
              v = m[2]
                .replace(/\s+#.*$/, "")
                .trim()
                .replace(/^(['"])(.*)\1$/, "$2");
            if (
              /^(?:BILLING|ACCOUNT|PROJECT)_EMAIL$/i.test(key) &&
              /^\S+@\S+\.\S+$/.test(v)
            )
              email = v;
            const tag =
              useFingerprints &&
              /(key|token|secret|password)/i.test(key) &&
              v.length >= 14 &&
              !/example|placeholder|your[_-]|\$|xxxx|changeme/i.test(v)
                ? crypto.createHmac("sha256", salt).update(v).digest("hex")
                : undefined;
            add(service(key), tag);
          }
        } else if (f === "package.json") {
          const pkg = JSON.parse(data);
          for (const dep of Object.keys({
            ...pkg.dependencies,
            ...pkg.devDependencies,
          }))
            add(service(dep));
        } else {
          add(service(f));
          for (const line of data.split("\n"))
            add(service(line.trim().split(/[ =:@]/)[0]));
        }
      } catch {
        skipped++;
      }
    }
    if (found) {
      const icon = await findLocalIcon(dir);
      projects.push({
        id: id(dir),
        name: path.basename(dir),
        links,
        email,
        ...(icon ? { icon } : {}),
      });
    }
    for (const d of list)
      if (
        d.isDirectory() &&
        !/^(\.|node_modules$|build$|target$|dist$|vendor$|venv$|coverage$|Pods$|__pycache__$|Library$)/.test(
          d.name,
        )
      ) {
        if (left <= 0) {
          skipped++;
          break;
        }
        await walk(path.join(dir, d.name), depth + 1);
      }
  }
  await walk(root, 0);
  return { projects, skipped };
}
const { classify, receiptSubject } = require("./classify.cjs");
function stripHtml(html) {
  return String(html || "")
    .replace(/<(?:script|style)\b[^>]*>[\s\S]*?<\/(?:script|style)>/gi, " ")
    .replace(/<(?:br\s*\/?|\/?(?:p|div|tr|li|h[1-6]|section|header|footer|table)\b[^>]*)>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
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
  `(${prefixSymbols}|\\b(?:${isoCodes})\\b|${bareSymbols})\\s*([0-9][0-9.,]*)|([0-9][0-9.,]*)\\s*(${prefixSymbols}|\\b(?:${isoCodes})\\b|€|£|¥|₹)`,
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
async function bill(source, account = "") {
  const msg = await simpleParser(source, {
    skipImageLinks: true,
    skipTextToHtml: true,
    maxHtmlLengthToParse: 250000,
  });
  const subject = msg.subject || "",
    from = msg.from?.value?.[0]?.address?.toLowerCase() || "",
    domain = from.split("@")[1] || "";
  if (!receiptSubject.test(subject)) return;
  const provider =
    names.find((n) =>
      providers[n]
        .split(" ")
        .some((d) => domain === d || domain.endsWith("." + d)),
    ) ||
    (/\b(?:claude|anthropic)\b/i.test(subject)
      ? "Anthropic"
      : /\b(?:chatgpt|openai)\b/i.test(subject)
        ? "OpenAI"
        : names.find((n) => subject.toLowerCase().includes(n.toLowerCase())));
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
async function importMail(paths, account) {
  const bills = [];
  let skipped = 0,
    total = 0;
  for (const file of paths) {
    try {
      const stat = await fs.stat(file);
      if (!stat.isFile() || stat.size > 80 * 1024 * 1024) {
        skipped++;
        continue;
      }
      const raw = await fs.readFile(file, "latin1");
      for (const part of raw.split(/^From [^\r\n]+\r?\n/gm)) {
        if (!part.trim()) continue;
        if (++total > 4000) return { bills, skipped: skipped + 1 };
        if (part.length > 2000000) {
          skipped++;
          continue;
        }
        try {
          const b = await bill(Buffer.from(part, "latin1"), account);
          if (b) bills.push(b);
        } catch {
          skipped++;
        }
      }
    } catch {
      skipped++;
    }
  }
  return { bills, skipped };
}
module.exports = { names, service, scan, bill, importMail, receiptSubject, id };

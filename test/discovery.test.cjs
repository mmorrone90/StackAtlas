const { test } = require("node:test"),
  assert = require("node:assert/strict"),
  fs = require("node:fs/promises"),
  os = require("node:os"),
  path = require("node:path"),
  { performance } = require("node:perf_hooks");
const mailparser = require("mailparser");
const { classify } = require("../classify.cjs");
const {
  bill,
  importMail,
  scan,
  service,
  names,
} = require("../discovery.cjs");

test("extractPrices parses valid currency formats and avoids polynomial ReDoS", async () => {
  const validCases = [
    ["Total: $20.00.", "USD", 20],
    ["Amount paid: US$ 1,234.56", "USD", 1234.56],
    ["Total: 1.234,56 €", "EUR", 1234.56],
    ["Total: 20 USD", "USD", 20],
    ["Total: CA$15.50", "CAD", 15.5],
    ["Total: £9.99", "GBP", 9.99],
  ];
  for (const [body, currency, amount] of validCases) {
    const eml = [
      "From: billing@openai.com",
      "To: user@example.com",
      "Subject: OpenAI invoice",
      "Content-Type: text/plain; charset=utf-8",
      "",
      body,
    ].join("\r\n");
    const res = await bill(Buffer.from(eml, "utf8"), "user@example.com");
    assert.equal(res.provider, "OpenAI");
    assert.equal(res.currency, currency, `Currency mismatch for: ${body}`);
    assert.equal(res.amount, amount, `Amount mismatch for: ${body}`);
  }

  const redosEml = [
    "From: billing@example.com",
    "To: user@example.com",
    "Subject: OpenAI invoice",
    "Content-Type: text/plain; charset=utf-8",
    "",
    "Total: " + "0".repeat(29900),
  ].join("\r\n");
  const t0 = performance.now();
  const res = await bill(Buffer.from(redosEml, "utf8"), "user@example.com");
  const elapsedMs = performance.now() - t0;
  assert.equal(res.provider, "OpenAI");
  assert.equal(res.amount, undefined);
  assert.ok(elapsedMs < 100, `Expected < 100ms, took ${elapsedMs.toFixed(1)}ms`);
});

test("classify and importMail handle promotional try-for-free subjects linearly", async (t) => {
  assert.equal(classify("Try Pro for free", ""), "notice");
  assert.equal(classify("Try our tool for free", ""), "notice");
  assert.equal(classify("Try Claude Pro for Free", ""), "notice");
  assert.equal(classify("Receipt for your order - try", "Payment received $20"), "purchase");
  assert.equal(classify("Invoice for order try", ""), "purchase");

  const tClassify = performance.now();
  const kind = classify("OpenAI invoice " + "try ".repeat(40000), "Hello");
  const classifyMs = performance.now() - tClassify;
  assert.equal(kind, "purchase");
  assert.ok(classifyMs < 50, `classify took ${classifyMs.toFixed(1)}ms`);

  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "classify-redos-"));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  const emlPath = path.join(dir, "folded.eml");
  const foldedLines = [];
  for (let i = 0; i < 40000; i += 20) {
    foldedLines.push(" " + "try ".repeat(20));
  }
  const eml = [
    "From: billing@openai.com",
    "To: user@example.com",
    "Subject: OpenAI invoice",
    ...foldedLines,
    "Content-Type: text/plain; charset=utf-8",
    "",
    "Hello",
  ].join("\r\n");
  await fs.writeFile(emlPath, eml, "utf8");

  const t0 = performance.now();
  const res = await importMail([emlPath], "user@example.com");
  const elapsedMs = performance.now() - t0;
  assert.equal(res.bills.length, 1);
  assert.equal(res.bills[0].provider, "OpenAI");
  assert.ok(elapsedMs < 200, `Expected < 200ms, took ${elapsedMs.toFixed(1)}ms`);
});

test("scan strips .env inline comments in linear time and preserves hash edge cases", async (t) => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "env-linear-"));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));

  const aDir = path.join(dir, "a");
  const bDir = path.join(dir, "b");
  await fs.mkdir(aDir);
  await fs.mkdir(bDir);
  await fs.writeFile(
    path.join(aDir, ".env"),
    [
      'ACCOUNT_EMAIL="ops@example.com" # inline comment',
      "OPENAI_API_KEY=fictional-secret-value-12345 # trailing comment # second",
      "STRIPE_KEY=foo#bar-not-a-comment-12345",
      "VERCEL_TOKEN=#leading-hash-value-12345",
    ].join("\n"),
    "utf8",
  );
  await fs.writeFile(
    path.join(bDir, ".env"),
    [
      "ACCOUNT_EMAIL=ops@example.com",
      "OPENAI_API_KEY=fictional-secret-value-12345",
      "STRIPE_KEY=foo#bar-not-a-comment-12345",
      "VERCEL_TOKEN=#leading-hash-value-12345",
    ].join("\n"),
    "utf8",
  );
  const res = await scan(dir, "salt");
  assert.equal(res.projects.length, 2);
  assert.equal(res.projects[0].email, "ops@example.com");
  assert.deepEqual(res.projects[0].links, res.projects[1].links);

  const redosDir = await fs.mkdtemp(path.join(os.tmpdir(), "env-redos-"));
  t.after(() => fs.rm(redosDir, { recursive: true, force: true }));
  for (const content of [
    "A=x" + " ".repeat(80000),
    "A=x" + " ".repeat(80000) + "y",
  ]) {
    await fs.writeFile(path.join(redosDir, ".env.test"), content, "utf8");
    const t0 = performance.now();
    await scan(redosDir, Buffer.alloc(32), { fingerprints: false });
    const elapsedMs = performance.now() - t0;
    assert.ok(elapsedMs < 100, `Expected < 100ms, took ${elapsedMs.toFixed(1)}ms`);
  }
});

test("findLocalIcon rejects intermediate and direct symlinks while loading real local icons", async (t) => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "icon-sec-"));
  const outside = await fs.mkdtemp(path.join(os.tmpdir(), "icon-outside-"));
  t.after(() =>
    Promise.all([
      fs.rm(root, { recursive: true, force: true }),
      fs.rm(outside, { recursive: true, force: true }),
    ]),
  );

  const canary = "<svg><!-- CANARY_OUTSIDE_ROOT --></svg>";
  const outsideIcon = path.join(outside, "icon.svg");
  await fs.writeFile(outsideIcon, canary, "utf8");

  // 1. Intermediate directory symlink: public -> outside
  const projDirSym = path.join(root, "proj-dir-sym");
  await fs.mkdir(projDirSym);
  await fs.writeFile(path.join(projDirSym, "package.json"), "{}");
  await fs.symlink(outside, path.join(projDirSym, "public"));

  // 2. Nested intermediate directory symlink: src/app -> outside
  const projNestedSym = path.join(root, "proj-nested-sym");
  await fs.mkdir(path.join(projNestedSym, "src"), { recursive: true });
  await fs.writeFile(path.join(projNestedSym, "package.json"), "{}");
  await fs.symlink(outside, path.join(projNestedSym, "src", "app"));

  // 3. Direct file symlink: icon.svg -> outside/icon.svg
  const projFileSym = path.join(root, "proj-file-sym");
  await fs.mkdir(projFileSym);
  await fs.writeFile(path.join(projFileSym, "package.json"), "{}");
  await fs.symlink(outsideIcon, path.join(projFileSym, "icon.svg"));

  // 4. Legitimate local icon: public/icon.svg
  const projValid = path.join(root, "proj-valid");
  await fs.mkdir(path.join(projValid, "public"), { recursive: true });
  await fs.writeFile(path.join(projValid, "package.json"), "{}");
  await fs.writeFile(
    path.join(projValid, "public", "icon.svg"),
    "<svg><circle r='4'/></svg>",
    "utf8",
  );

  const res = await scan(root, Buffer.alloc(32));
  assert.equal(res.projects.length, 4);
  const byName = Object.fromEntries(res.projects.map((p) => [p.name, p]));
  assert.equal(byName["proj-dir-sym"].icon, undefined);
  assert.equal(byName["proj-nested-sym"].icon, undefined);
  assert.equal(byName["proj-file-sym"].icon, undefined);
  assert.ok(
    byName["proj-valid"].icon.startsWith("data:image/svg+xml;base64,"),
  );
  assert.ok(!JSON.stringify(res).includes("CANARY_OUTSIDE_ROOT"));
});

test("stripHtml handles normal HTML receipts and avoids ReDoS on malformed tags", async () => {
  const validHtml =
    "From: billing@openai.com\r\n" +
    "To: user@example.com\r\n" +
    "Subject: OpenAI invoice\r\n" +
    "Content-Type: text/html; charset=utf-8\r\n\r\n" +
    '<html><head><style>.a{color:red}</style><script>var total = "$999.00";</script></head>' +
    '<body><a title="a>b">Invoice</a><p>Subtotal: $10.00</p><p>Total paid: $12.50</p></body></html>';
  const parsed = await bill(validHtml, "user@example.com");
  assert.equal(parsed.provider, "OpenAI");
  assert.equal(parsed.currency, "USD");
  assert.equal(parsed.amount, 12.5);

  // Unclosed <script> does not discard trailing text or hang.
  const unclosedScript =
    "From: billing@openai.com\r\n" +
    "To: user@example.com\r\n" +
    "Subject: OpenAI invoice\r\n" +
    "Content-Type: text/html; charset=utf-8\r\n\r\n" +
    "<script>Total: $25.00";
  const parsedUnclosed = await bill(unclosedScript, "user@example.com");
  assert.equal(parsedUnclosed.provider, "OpenAI");
  assert.equal(parsedUnclosed.amount, 25);

  for (const payload of [
    "<div ".repeat(20000),
    "<script>".repeat(20000),
    "<".repeat(50000),
  ]) {
    const eml =
      "From: billing@example.com\r\n" +
      "Subject: OpenAI invoice\r\n" +
      "Content-Type: text/html\r\n\r\n" +
      payload;
    const t0 = performance.now();
    const res = await bill(Buffer.from(eml, "latin1"), "user@example.com");
    const elapsedMs = performance.now() - t0;
    assert.equal(res.provider, "OpenAI");
    assert.ok(
      elapsedMs < 100,
      `Expected < 100ms for malformed HTML, took ${elapsedMs.toFixed(1)}ms`,
    );
  }
});

test("scan enforces icon precedence, symlink/cap guardrails, concurrency bound, and dirent icon filtering", async (t) => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "scan-perf-"));
  t.after(() => fs.rm(root, { recursive: true, force: true }));

  // Icon precedence: icon.svg > public/favicon.svg > favicon.ico, and build/icon.png works
  const p1 = path.join(root, "prec-1");
  await fs.mkdir(path.join(p1, "public"), { recursive: true });
  await fs.writeFile(path.join(p1, "package.json"), "{}");
  await fs.writeFile(path.join(p1, "favicon.ico"), "ico-data");
  await fs.writeFile(path.join(p1, "public", "favicon.svg"), "<svg>pub</svg>");
  await fs.writeFile(path.join(p1, "icon.svg"), "<svg>root</svg>");

  const p2 = path.join(root, "prec-2");
  await fs.mkdir(path.join(p2, "public"), { recursive: true });
  await fs.writeFile(path.join(p2, "package.json"), "{}");
  await fs.writeFile(path.join(p2, "favicon.ico"), "ico-data");
  await fs.writeFile(path.join(p2, "public", "favicon.svg"), "<svg>pub</svg>");

  const p3 = path.join(root, "prec-build");
  await fs.mkdir(path.join(p3, "build"), { recursive: true });
  await fs.writeFile(path.join(p3, "package.json"), "{}");
  await fs.writeFile(path.join(p3, "build", "icon.png"), "png-data");

  // Oversized manifest (> 524288) and oversized icon (> 49152)
  const pCaps = path.join(root, "caps");
  await fs.mkdir(pCaps);
  await fs.writeFile(path.join(pCaps, ".env"), "OPENAI_API_KEY=" + "a".repeat(530000));
  await fs.writeFile(path.join(pCaps, "icon.png"), Buffer.alloc(50000, 1));

  // Depth > 11
  let deep = path.join(root, "deep");
  for (let i = 0; i < 13; i++) deep = path.join(deep, "d" + i);
  await fs.mkdir(deep, { recursive: true });
  await fs.writeFile(path.join(deep, "package.json"), "{}");

  // Multiple iconless sibling projects to exercise concurrency & dirent filtering
  for (let i = 0; i < 25; i++) {
    const d = path.join(root, `svc-${String(i).padStart(2, "0")}`);
    await fs.mkdir(d);
    await fs.writeFile(path.join(d, "package.json"), JSON.stringify({ dependencies: { vercel: "1" } }));
  }

  let inFlight = 0;
  let maxInFlight = 0;
  const absentIconLstats = [];
  const wrap = (name) => {
    const orig = fs[name].bind(fs);
    t.mock.method(fs, name, async (...args) => {
      if (name === "lstat") {
        const p = String(args[0]);
        if (p.includes("svc-") && (p.endsWith("favicon.ico") || p.endsWith("icon.svg") || p.includes("public"))) {
          absentIconLstats.push(p);
        }
      }
      inFlight++;
      if (inFlight > maxInFlight) maxInFlight = inFlight;
      try {
        return await orig(...args);
      } finally {
        inFlight--;
      }
    });
  };
  wrap("readdir");
  wrap("lstat");
  wrap("readFile");

  const res = await scan(root, "salt");
  const byName = Object.fromEntries(res.projects.map((p) => [p.name, p]));

  assert.equal(
    byName["prec-1"].icon,
    "data:image/svg+xml;base64," + Buffer.from("<svg>root</svg>").toString("base64"),
  );
  assert.equal(
    byName["prec-2"].icon,
    "data:image/svg+xml;base64," + Buffer.from("<svg>pub</svg>").toString("base64"),
  );
  assert.equal(
    byName["prec-build"].icon,
    "data:image/png;base64," + Buffer.from("png-data").toString("base64"),
  );
  assert.equal(byName["caps"].links.length, 0);
  assert.equal(byName["caps"].icon, undefined);
  assert.equal(byName["d12"], undefined);
  assert.ok(res.skipped >= 2, `Expected skipped >= 2, got ${res.skipped}`);
  assert.ok(
    maxInFlight > 1 && maxInFlight <= 12,
    `Expected 1 < maxInFlight <= 12, got ${maxInFlight}`,
  );
  assert.deepEqual(absentIconLstats, []);
});

test("importMail streams mbox/eml with header pre-filtering, RFC 2047, chunk-boundary framing, and caps", async (t) => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "mbox-stream-"));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));

  const origSimpleParser = mailparser.simpleParser;
  let parseCalls = 0;
  t.mock.method(mailparser, "simpleParser", async (...args) => {
    parseCalls++;
    return origSimpleParser(...args);
  });

  // Build an mbox > 64 KiB so a "From " separator crosses a stream chunk boundary
  const pad = "X".repeat(65500);
  const nonReceipt =
    "From a@example.com Tue May 12 12:00:00 2026\n" +
    "From: news@example.com\r\n" +
    "To: user@example.com\r\n" +
    "Subject: Weekly newsletter\r\n\r\n" +
    pad +
    "\r\n";
  const rfc2047Subject =
    "=?UTF-8?B?" + Buffer.from("Your Vercel invoice").toString("base64") + "?=";
  const encodedReceipt =
    "From b@example.com Tue May 12 12:00:00 2026\n" +
    "From: billing@vercel.com\r\n" +
    "To: user@example.com\r\n" +
    "Message-ID: <enc-1@vercel.com>\r\n" +
    "Subject: " + rfc2047Subject + "\r\n\r\n" +
    "Total: $29.00\r\n";
  const foldedReceipt =
    "From c@example.com Tue May 12 12:00:00 2026\n" +
    "From: billing@openai.com\r\n" +
    "To: user@example.com\r\n" +
    "Message-ID: <fold-1@openai.com>\r\n" +
    "Subject: Monthly\r\n" +
    " invoice for ChatGPT Plus\r\n\r\n" +
    "Payment received $20.00 per month\r\n";
  const oversized =
    "From d@example.com Tue May 12 12:00:00 2026\n" +
    "From: billing@stripe.com\r\n" +
    "Subject: Stripe invoice\r\n\r\n" +
    "A".repeat(2000100) +
    "\r\n";

  const mboxPath = path.join(dir, "archive.mbox");
  await fs.writeFile(
    mboxPath,
    nonReceipt + encodedReceipt + foldedReceipt + oversized,
    "latin1",
  );

  // Single .eml without From separator
  const emlPath = path.join(dir, "single.eml");
  await fs.writeFile(
    emlPath,
    "From: billing@stripe.com\r\nTo: user@example.com\r\nMessage-ID: <s1>\r\nSubject: =?UTF-8?Q?Stripe_receipt?=\r\n\r\nPaid $15.00\r\n",
    "utf8",
  );

  const res = await importMail([mboxPath, emlPath], "user@example.com");
  assert.equal(res.skipped, 1); // oversized message
  assert.equal(res.bills.length, 3);
  assert.deepEqual(
    res.bills.map((b) => [b.provider, b.amount]),
    [
      ["Vercel", 29],
      ["OpenAI", 20],
      ["Stripe", 15],
    ],
  );
  // Only the 3 matching receipts should have invoked simpleParser (nonReceipt bypassed)
  assert.equal(parseCalls, 3);

  // Verify 4000-message cap
  const capPath = path.join(dir, "cap.mbox");
  const chunkMsg =
    "From x@example.com Tue May 12 12:00:00 2026\nFrom: a@b.com\nSubject: Hi\n\nBody\n";
  await fs.writeFile(capPath, chunkMsg.repeat(4005), "latin1");
  const capRes = await importMail([capPath], "user@example.com");
  assert.equal(capRes.bills.length, 0);
  assert.equal(capRes.skipped, 1);
  assert.equal(parseCalls, 3); // none of the 4005 non-receipts called simpleParser

  // Verify 80 MiB file limit via fs.stat mock
  const bigPath = path.join(dir, "huge.mbox");
  await fs.writeFile(bigPath, "", "utf8");
  const origStat = fs.stat.bind(fs);
  t.mock.method(fs, "stat", async (p) => {
    if (p === bigPath) {
      return { isFile: () => true, size: 80 * 1024 * 1024 + 1 };
    }
    return origStat(p);
  });
  const bigRes = await importMail([bigPath], "user@example.com");
  assert.equal(bigRes.bills.length, 0);
  assert.equal(bigRes.skipped, 1);
});

test("precomputed provider lookup tables preserve service and bill matching semantics", async (t) => {
  assert.equal(service("NEXT_PUBLIC_OPENAI_API_KEY"), "OpenAI");
  assert.equal(service("VITE_SUPABASE_URL"), "Supabase");
  assert.equal(service("REACT_APP_STRIPE_PK"), "Stripe");
  assert.equal(service("EXPO_PUBLIC_POSTHOG_KEY"), "PostHog");
  assert.equal(service("PUBLIC_VERCEL_URL"), "Vercel");
  assert.equal(service("CLAUDE_API_KEY"), "Anthropic");
  assert.equal(service("GOOGLE_GENAI_API_KEY"), "Gemini");
  assert.equal(service("GOOGLE_GENERATIVE_AI_KEY"), "Gemini");
  assert.equal(service(""), null);
  assert.equal(service("UNKNOWN_WIDGET_KEY"), null);

  // Multi-level subdomain match
  const sub = await bill(
    "From: no-reply@mail.billing.stripe.com\r\nTo: u@e.com\r\nSubject: Your invoice\r\n\r\nTotal $10",
  );
  assert.equal(sub.provider, "Stripe");

  // Deceptive domain suffix must not match
  const deceptive = await bill(
    "From: no-reply@stripe.com.evil.example\r\nTo: u@e.com\r\nSubject: Your invoice\r\n\r\nTotal $10",
  );
  assert.equal(deceptive, undefined);

  // Trailing dot in parsed From domain must not match
  t.mock.method(mailparser, "simpleParser", async () => ({
    subject: "Your invoice",
    from: { value: [{ address: "no-reply@stripe.com." }] },
    to: { value: [{ address: "u@e.com" }] },
    text: "Total $10",
  }));
  const trailingDot = await bill(
    "From: no-reply@stripe.com.\r\nTo: u@e.com\r\nSubject: Your invoice\r\n\r\nTotal $10",
  );
  assert.equal(trailingDot, undefined);
  t.mock.restoreAll();

  // Subject fallback respects names declaration order
  const firstTwo = names.slice(0, 2); // ["OpenAI", "Anthropic"]
  const tie = await bill(
    `From: billing@example.com\r\nTo: u@e.com\r\nSubject: Invoice for ${firstTwo[1]} and ${firstTwo[0]}\r\n\r\nTotal $10`,
  );
  // Explicit claude/anthropic check runs before chatgpt/openai
  assert.equal(tie.provider, "Anthropic");

  const orderTie = await bill(
    "From: billing@example.com\r\nTo: u@e.com\r\nSubject: Invoice for Stripe and Supabase\r\n\r\nTotal $10",
  );
  // Supabase appears before Stripe in names
  assert.equal(orderTie.provider, "Supabase");
});

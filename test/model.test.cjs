const { test } = require("node:test"),
  assert = require("node:assert/strict"),
  fs = require("node:fs/promises"),
  os = require("node:os"),
  path = require("node:path");
const { bill, importMail, scan } = require("../discovery.cjs");
const model = import("../src/model.mjs");
const receipt = (to, amount, subject = "Your Vercel invoice") =>
  "From: Accounts <billing@vercel.com>\r\nTo: " +
  to +
  "\r\nMessage-ID: <" +
  to +
  ">\r\nSubject: " +
  subject +
  "\r\nDate: Tue, 12 May 2026 12:00:00 +0000\r\n\r\nTotal " +
  amount +
  "\r\n";
test("review mail from two inboxes and remove duplicate messages", async (t) => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "bills-"));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  const file = path.join(dir, "export.mbox");
  const one = receipt("one@example.com", "€1.234,50"),
    two = receipt("two@example.com", "$17.75");
  await fs.writeFile(
    file,
    [one, one, two]
      .map((s) => "From sender@example.com Tue May 12 12:00:00 2026\n" + s)
      .join(""),
  );
  const res = await importMail([file]);
  const { merge, empty, total } = await model;
  const d = merge(empty(), res, "Files", "");
  assert.deepEqual(
    d.bills.map((b) => [b.email, b.amount]),
    [
      ["one@example.com", 1234.5],
      ["two@example.com", 17.75],
    ],
  );
  assert.equal(total(d), 0);
  assert.equal(merge(d, res, "Files", "").bills.length, 2);
  assert.ok(!JSON.stringify(d).includes("Total"));
});
test("ignore unrelated mail and avoid choosing between multiple amounts", async () => {
  assert.equal(
    await bill(receipt("a@example.com", "$32", "Newsletter")),
    undefined,
  );
  assert.equal(
    (await bill(receipt("b@example.com", "$2.00 $15.00"))).amount,
    undefined,
  );
});
test("shared credentials stay masked, templates are ignored", async (t) => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "scan-"));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  const key = "fictional-value-for-tests";
  for (const name of ["one", "two", "node_modules"]) {
    await fs.mkdir(path.join(dir, name));
    await fs.writeFile(
      path.join(dir, name, ".env"),
      "OPENAI_API_KEY=" + key + "\nACCOUNT_EMAIL=test@example.com",
    );
    await fs.writeFile(
      path.join(dir, name, ".env.example"),
      "VERCEL_TOKEN=placeholder",
    );
  }
  const data = await scan(dir, "salt");
  assert.equal(data.projects.length, 2);
  assert.equal(data.projects[0].links.length, 1);
  assert.equal(data.projects[0].email, "test@example.com");
  assert.equal(data.projects[0].links[0].tag, data.projects[1].links[0].tag);
  assert.ok(!JSON.stringify(data).includes(key));
});
test("monthly budget counts shared plans once and excludes other currencies", async () => {
  const { sample, total } = await model,
    d = sample();
  assert.equal(total(d), 150);
  assert.equal(total(d, d.projects[0]), 67);
  assert.equal(total(d, d.projects[0], undefined, true), 49);
  d.bills[0].period = "year";
  d.bills[0].amount = 240;
  assert.equal(total(d), 150);
  d.bills[0].currency = "EUR";
  assert.equal(total(d), 130);
});
test("cloud imports use service endpoints and return only project metadata", async (t) => {
  const { cloud, clouds } = require("../connectors.cjs");
  for (const [source, [url, key]] of Object.entries(clouds)) {
    const list = [{ id: "id", name: "app", secret: "sensitive" }];
    t.mock.method(global, "fetch", async (u, options) => {
      assert.equal(u, url);
      assert.equal(options.headers.Authorization, "Bearer token");
      return { ok: true, json: async () => (key ? { [key]: list } : list) };
    });
    const out = await cloud({
      source,
      token: "token",
      email: "demo@example.com",
    });
    assert.equal(out.projects[0].links[0].name, source);
    assert.ok(!JSON.stringify(out).includes("sensitive"));
    t.mock.restoreAll();
  }
});
test("renewal grouping, repeat receipt detection, and project deduplication", async () => {
  const {
    empty,
    merge,
    renewalGroups,
    isRepeatReceipt,
    mergeProjects,
    duplicateProjectCandidates,
    stripFingerprints,
  } = await model;
  const bills = [
    {
      id: "r1",
      provider: "Vercel",
      email: "team@example.com",
      date: "2026-11-01",
      kind: "subscription",
      period: "month",
      amount: 20,
      currency: "USD",
      approved: true,
      projectIds: ["p1"],
    },
    {
      id: "r2",
      provider: "Vercel",
      email: "team@example.com",
      date: "2026-12-01",
      kind: "subscription",
      period: "month",
      amount: 20,
      currency: "USD",
      approved: false,
      projectIds: [],
    },
    {
      id: "n1",
      provider: "Vercel",
      email: "team@example.com",
      date: "2026-12-02",
      kind: "notice",
      period: "once",
      approved: false,
      projectIds: [],
    },
  ];
  const groups = renewalGroups(bills);
  assert.equal(groups.length, 1);
  assert.equal(groups[0].bills.length, 2);
  assert.equal(groups[0].approved, 1);
  assert.equal(groups[0].pending, 1);
  assert.equal(isRepeatReceipt(bills[1], bills), true);
  assert.equal(isRepeatReceipt(bills[0], bills), false);
  assert.equal(isRepeatReceipt(bills[2], bills), false);

  // Two distinct local folders with the same basename from the same scan stay separate.
  let d = merge(
    empty(),
    {
      projects: [
        { id: "loc1", name: "web-app", email: "", links: [{ name: "OpenAI", tag: "h1" }] },
        { id: "loc2", name: "web-app", email: "", links: [{ name: "Stripe", tag: "h2" }] },
      ],
      skipped: 0,
    },
    "Project folder",
    "",
  );
  assert.equal(d.projects.length, 2);
  assert.equal(duplicateProjectCandidates(d.projects).length, 1);

  // Cloud project deduplicates with a single matching local project.
  const singleLocal = merge(
    empty(),
    {
      projects: [
        { id: "l1", name: "orbit-shop", email: "", links: [{ name: "OpenAI", tag: "t1" }] },
      ],
      skipped: 0,
    },
    "Project folder",
    "",
  );
  const mergedCloud = merge(
    singleLocal,
    {
      projects: [
        { id: "gh1", name: "acme/orbit-shop", email: "dev@example.com", links: [{ name: "GitHub" }] },
      ],
      skipped: 0,
    },
    "GitHub",
    "dev@example.com",
  );
  assert.equal(mergedCloud.projects.length, 1);
  assert.equal(mergedCloud.projects[0].id, "l1");
  assert.equal(mergedCloud.projects[0].email, "dev@example.com");
  assert.deepEqual(
    mergedCloud.projects[0].links.map((l) => l.name),
    ["OpenAI", "GitHub"],
  );
  assert.equal(stripFingerprints(mergedCloud).projects[0].links[0].tag, undefined);

  // Manual mergeProjects remaps bills and unions links.
  const withBills = {
    ...d,
    bills: [{ id: "b1", projectIds: ["loc1", "loc2"] }],
  };
  const combined = mergeProjects(withBills, "loc1", "loc2");
  assert.equal(combined.projects.length, 1);
  assert.deepEqual(combined.bills[0].projectIds, ["loc1"]);
  assert.deepEqual(
    combined.projects[0].links.map((l) => l.name),
    ["OpenAI", "Stripe"],
  );
});
test("scan respects fingerprints: false privacy option", async (t) => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "scan-nofp-"));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  await fs.writeFile(
    path.join(dir, ".env"),
    "OPENAI_API_KEY=fictional-secret-value-12345",
  );
  const data = await scan(dir, "salt", { fingerprints: false });
  assert.equal(data.projects.length, 1);
  assert.equal(data.projects[0].links[0].name, "OpenAI");
  assert.equal(data.projects[0].links[0].tag, undefined);
});
test("brand logo map covers all 50 services and email providers", () => {
  const { names } = require("../discovery.cjs");
  const src = require("node:fs").readFileSync(
    path.join(__dirname, "..", "src", "logos.jsx"),
    "utf8",
  );
  const providers = [
    "Google",
    "Gmail",
    "Zoho",
    "Zoho Europe",
    "Zoho Mail Europe",
    "Microsoft",
    "iCloud",
    "Yahoo",
    "Fastmail",
    "AOL",
    "Proton",
  ];
  const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  for (const name of [...names, ...providers]) {
    assert.match(
      src,
      new RegExp(`(?:"${escape(name)}"|\\b${escape(name)})\\s*:`),
      `Missing SVG brand logo for: ${name}`,
    );
  }
});
test("serviceAccounts, projectAccounts, setServiceAccount, and mergeLinks preserve attribution", async () => {
  const {
    empty,
    merge,
    serviceAccounts,
    projectAccounts,
    setServiceAccount,
  } = await model;
  assert.equal(
    (await bill(receipt("c@example.com", "$2.00 $15.00"))).amount,
    undefined,
  );
  let d = {
    ...empty(),
    projects: [
      {
        id: "p1",
        name: "acme/app",
        email: "dev@acme.com",
        links: [{ name: "GitHub", account: "@acme" }, { name: "Vercel" }],
      },
    ],
    bills: [
      {
        id: "b1",
        provider: "Vercel",
        email: "billing@acme.com",
        projectIds: [],
        approved: false,
      },
      {
        id: "b2",
        provider: "Stripe",
        email: "finance@acme.com",
        projectIds: ["p1"],
        approved: true,
      },
    ],
  };
  assert.deepEqual(serviceAccounts(d.projects[0], "GitHub", d), {
    accounts: ["@acme"],
    hint: "",
  });
  assert.deepEqual(serviceAccounts(d.projects[0], "Vercel", d), {
    accounts: [],
    hint: "billing@acme.com",
  });
  assert.deepEqual(projectAccounts(d.projects[0], d), [
    "dev@acme.com",
    "@acme",
    "finance@acme.com",
  ]);
  d = setServiceAccount(d, "p1", "Vercel", "ops@acme.com");
  assert.deepEqual(serviceAccounts(d.projects[0], "Vercel", d), {
    accounts: ["ops@acme.com"],
    hint: "",
  });
  d = setServiceAccount(d, "p1", "Cloudflare", "dns@acme.com");
  assert.equal(
    d.projects[0].links.find((l) => l.name === "Cloudflare")?.account,
    "dns@acme.com",
  );
  d = merge(
    d,
    {
      projects: [
        {
          id: "p1",
          name: "acme/app",
          email: "",
          links: [{ name: "GitHub" }, { name: "Resend", account: "mail@acme.com" }],
        },
      ],
      skipped: 0,
    },
    "GitHub",
    "dev@acme.com",
  );
  assert.equal(
    d.projects[0].links.find((l) => l.name === "GitHub")?.account,
    "@acme",
  );
  assert.equal(
    d.projects[0].links.find((l) => l.name === "Resend")?.account,
    "mail@acme.com",
  );
  d = setServiceAccount(d, "p1", "Vercel", "");
  assert.equal(
    d.projects[0].links.find((l) => l.name === "Vercel")?.account,
    undefined,
  );
});
test("merge backfills amount and currency on unapproved bills without touching approved bills", async () => {
  const { empty, merge } = await model;
  const start = {
    ...empty(),
    bills: [
      {
        id: "u1",
        provider: "Google Cloud",
        email: "ops@example.com",
        kind: "subscription",
        period: "once",
        approved: false,
        projectIds: [],
      },
      {
        id: "a1",
        provider: "Vercel",
        email: "ops@example.com",
        kind: "subscription",
        period: "month",
        amount: 20,
        currency: "USD",
        approved: true,
        projectIds: ["p1"],
      },
    ],
  };
  const next = merge(
    start,
    {
      bills: [
        {
          id: "u1",
          provider: "Google Cloud",
          email: "ops@example.com",
          kind: "subscription",
          period: "month",
          amount: 25,
          currency: "GBP",
          approved: false,
          projectIds: [],
        },
        {
          id: "a1",
          provider: "Vercel",
          email: "ops@example.com",
          kind: "subscription",
          period: "month",
          amount: 99,
          currency: "EUR",
          approved: false,
          projectIds: [],
        },
      ],
      skipped: 0,
    },
    "Zoho Europe",
    "ops@example.com",
  );
  assert.equal(next.bills.find((b) => b.id === "u1").amount, 25);
  assert.equal(next.bills.find((b) => b.id === "u1").currency, "GBP");
  assert.equal(next.bills.find((b) => b.id === "u1").period, "month");
  assert.equal(next.bills.find((b) => b.id === "u1").approved, false);
  assert.equal(next.bills.find((b) => b.id === "a1").amount, 20);
  assert.equal(next.bills.find((b) => b.id === "a1").currency, "USD");
  assert.equal(next.bills.find((b) => b.id === "a1").approved, true);
});
test("scan picks up local favicon icon and merge preserves manual icons while refreshing synced icons", async (t) => {
  const { empty, merge } = await model;
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "scan-icon-"));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  await fs.writeFile(path.join(dir, "package.json"), JSON.stringify({ dependencies: { vercel: "1" } }));
  await fs.mkdir(path.join(dir, "public"));
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><rect width="16" height="16"/></svg>';
  await fs.writeFile(path.join(dir, "public", "favicon.svg"), svg);
  const scanned = await scan(dir, "salt");
  assert.equal(scanned.projects.length, 1);
  assert.ok(scanned.projects[0].icon.startsWith("data:image/svg+xml;base64,"));

  // Synced icon refreshes when iconManual is false.
  const d1 = merge(empty(), scanned, "Project folder", "");
  const syncedIcon2 = "data:image/png;base64,AAAA";
  const d2 = merge(
    d1,
    { projects: [{ ...scanned.projects[0], icon: syncedIcon2 }] },
    "Project folder",
    "",
  );
  assert.equal(d2.projects[0].icon, syncedIcon2);

  // Manual icon is preserved on resync.
  const manualIcon = "data:image/png;base64,BBBB";
  const dManual = {
    ...d2,
    projects: [{ ...d2.projects[0], icon: manualIcon, iconManual: true }],
  };
  const d3 = merge(
    dManual,
    { projects: [{ ...scanned.projects[0], icon: "data:image/png;base64,CCCC" }] },
    "Project folder",
    "",
  );
  assert.equal(d3.projects[0].icon, manualIcon);
  assert.equal(d3.projects[0].iconManual, true);
});

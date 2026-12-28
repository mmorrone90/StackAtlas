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
test("buildWorkspaceIndex matches unindexed services, serviceAccounts, projectAccounts, and total", async () => {
  const {
    sample,
    services,
    serviceAccounts,
    projectAccounts,
    total,
    buildWorkspaceIndex,
  } = await model;

  const verifyParity = (d) => {
    const idx = buildWorkspaceIndex(d);
    assert.equal(idx.monthlyTotal, total(d));
    d.projects.forEach((p, i) => {
      assert.equal(idx.projectIndexById.get(p.id), i);
      const expectedServices = services(p, d);
      assert.deepEqual(idx.servicesByProjectId.get(p.id), expectedServices);
      assert.deepEqual(idx.accountsByProjectId.get(p.id), projectAccounts(p, d));

      const summary = idx.projectSummaryById.get(p.id);
      assert.equal(summary.monthlyTotal, total(d, p));
      assert.equal(summary.exclusiveMonthlyTotal, total(d, p, undefined, true));

      const expectedHasApprovedCost = d.bills.some(
        (b) =>
          b.approved &&
          b.period !== "once" &&
          b.currency === d.currency &&
          b.projectIds.includes(p.id),
      );
      assert.equal(summary.hasApprovedCost, expectedHasApprovedCost);

      const nonbill = (b) =>
        ["signup", "trial", "notice"].includes(
          b.kind || (b.period === "once" ? "purchase" : "subscription"),
        );
      const expectedHasPending = d.bills.some(
        (b) => !b.approved && !nonbill(b) && expectedServices.includes(b.provider),
      );
      assert.equal(summary.hasPendingBill, expectedHasPending);

      for (const svc of expectedServices) {
        assert.deepEqual(
          idx.serviceAccountsByProject.get(p.id).get(svc),
          serviceAccounts(p, svc, d),
        );
        assert.equal(
          summary.monthlyByService.get(svc) || 0,
          total(d, p, svc),
        );
        const expectedProjects = d.projects.filter((q) =>
          services(q, d).includes(svc),
        );
        assert.deepEqual(idx.projectsByService.get(svc), expectedProjects);
      }
    });
  };

  verifyParity(sample());

  // Multi-project edge-case dataset: yearly, other currency, notices, pending bills,
  // duplicate projectIds on a bill, single-email hint vs multi-email no hint, link accounts.
  const edge = {
    projects: [
      {
        id: "p1",
        name: "Alpha App",
        email: "alpha@example.com",
        links: [
          { name: "Vercel", account: "vercel@example.com" },
          { name: "Stripe" },
          { name: "Cloudflare" },
        ],
      },
      {
        id: "p2",
        name: "Beta App",
        email: "",
        links: [{ name: "Vercel" }, { name: "OpenAI" }],
      },
      {
        id: "p3",
        name: "Gamma App",
        email: "gamma@example.com",
        links: [{ name: "Resend" }],
      },
    ],
    bills: [
      {
        id: "b1",
        provider: "Vercel",
        email: "billing@example.com",
        amount: 120,
        currency: "USD",
        period: "year",
        kind: "subscription",
        approved: true,
        projectIds: ["p1", "p2", "p1"],
      },
      {
        id: "b2",
        provider: "Stripe",
        email: "only-stripe@example.com",
        amount: 30,
        currency: "USD",
        period: "month",
        kind: "subscription",
        approved: false,
        projectIds: [],
      },
      {
        id: "b3",
        provider: "Cloudflare",
        email: "cf1@example.com",
        amount: 20,
        currency: "EUR",
        period: "month",
        kind: "subscription",
        approved: true,
        projectIds: ["p1"],
      },
      {
        id: "b4",
        provider: "Cloudflare",
        email: "cf2@example.com",
        amount: 10,
        currency: "USD",
        period: "once",
        kind: "purchase",
        approved: true,
        projectIds: ["p1"],
      },
      {
        id: "b5",
        provider: "Sentry",
        email: "ops@example.com",
        amount: 26,
        currency: "USD",
        period: "month",
        kind: "subscription",
        approved: true,
        projectIds: ["p2"],
      },
      {
        id: "b6",
        provider: "IgnoredNotice",
        email: "ops@example.com",
        kind: "notice",
        period: "once",
        approved: true,
        projectIds: ["p2"],
      },
      {
        id: "b7",
        provider: "Resend",
        email: "trial@example.com",
        kind: "trial",
        period: "once",
        approved: false,
        projectIds: [],
      },
    ],
    currency: "USD",
    budget: 100,
    history: [],
    ignored: [],
  };
  verifyParity(edge);
  const edgeIdx = buildWorkspaceIndex(edge);
  assert.ok(edgeIdx.searchTextByProjectId.get("p2").includes("sentry"));
  assert.ok(edgeIdx.searchTextByProjectId.get("p1").includes("vercel@example.com"));
});
test("buildRepeatReceiptIndex and totalsByEmail match unindexed helpers across edge cases", async () => {
  const {
    isRepeatReceipt,
    buildRepeatReceiptIndex,
    total,
    totalsByEmail,
  } = await model;

  const bills = [
    // Approved recurring peer
    { id: "1", provider: " Vercel ", email: "TEAM@Example.com ", kind: "subscription", period: "month", amount: 20, currency: "USD", approved: true, projectIds: [] },
    // Unapproved repeat of #1
    { id: "2", provider: "vercel", email: "team@example.com", kind: "subscription", period: "month", amount: 20, currency: "USD", approved: false, projectIds: [] },
    // Non-billable (trial/signup/notice)
    { id: "3", provider: "Vercel", email: "team@example.com", kind: "trial", period: "once", approved: false, projectIds: [] },
    { id: "4", provider: "Vercel", email: "team@example.com", kind: "signup", period: "once", approved: false, projectIds: [] },
    { id: "5", provider: "Vercel", email: "team@example.com", kind: "notice", period: "once", approved: false, projectIds: [] },
    // Empty provider or email
    { id: "6", provider: "   ", email: "team@example.com", kind: "subscription", period: "month", approved: false, projectIds: [] },
    { id: "7", provider: "Vercel", email: "", kind: "subscription", period: "month", approved: false, projectIds: [] },
    // Duplicate ID only (no distinct peer)
    { id: "dup", provider: "Linear", email: "ops@example.com", kind: "subscription", period: "month", approved: false, projectIds: [] },
    { id: "dup", provider: "Linear", email: "ops@example.com", kind: "subscription", period: "month", approved: false, projectIds: [] },
    // Approved one-time bill should NOT make an unapproved bill a repeat receipt
    { id: "once1", provider: "OpenAI", email: "ai@example.com", kind: "purchase", period: "once", amount: 50, currency: "USD", approved: true, projectIds: [] },
    { id: "once2", provider: "OpenAI", email: "ai@example.com", kind: "subscription", period: "month", amount: 20, currency: "USD", approved: false, projectIds: [] },
    // Collision test for "::" delimiter
    { id: "c1", provider: "a::b", email: "c@example.com", kind: "subscription", period: "month", approved: false, projectIds: [] },
    { id: "c2", provider: "a", email: "b::c@example.com", kind: "subscription", period: "month", approved: false, projectIds: [] },
    // Yearly & other currency for totalsByEmail
    { id: "y1", provider: "GitHub", email: "team@example.com", kind: "subscription", period: "year", amount: 120, currency: "USD", approved: true, projectIds: [] },
    { id: "e1", provider: "GitHub", email: "team@example.com", kind: "subscription", period: "month", amount: 50, currency: "EUR", approved: true, projectIds: [] },
  ];

  const idx = buildRepeatReceiptIndex(bills);
  for (const b of bills) {
    assert.equal(idx.has(b), isRepeatReceipt(b, bills), `Mismatch for bill ${b.id}`);
  }
  assert.equal(idx.has({ id: "external", provider: "Vercel", email: "team@example.com", kind: "subscription", period: "month", approved: false }), true);
  assert.equal(idx.has(null), false);

  const d = { bills, currency: "USD" };
  const byEmail = totalsByEmail(d);
  const emails = [...new Set(bills.map((b) => b.email).filter(Boolean))];
  for (const email of emails) {
    assert.equal(
      byEmail.get(email) || 0,
      total({ ...d, bills: d.bills.filter((b) => b.email === email) }),
      `Total mismatch for ${email}`,
    );
  }
});
test("indexed merge handles cross-source slug match, ambiguous skips, live source updates, link tags, and duplicate bills", async () => {
  const { empty, merge } = await model;

  // Ambiguous slug: two existing projects lack "GitHub" source -> incoming should append, not merge.
  const start = {
    ...empty(),
    projects: [
      { id: "p1", name: "my-app", email: "", links: [{ name: "Vercel", tag: undefined }, { name: "Vercel", tag: "" }, { name: "Vercel", tag: null }], sources: ["Project folder"] },
      { id: "p2", name: "My App", email: "", links: [], sources: ["Project folder"] },
      { id: "p3", name: "unique-app", email: "", links: [{ name: "Stripe", tag: undefined }], sources: ["Project folder"] },
    ],
    ignored: ["ign1"],
  };

  const next = merge(
    start,
    {
      projects: [
        // Ambiguous slug -> appends
        { id: "gh-amb", name: "org/my-app", email: "a@example.com", links: [{ name: "GitHub" }] },
        // Unique slug -> merges into p3, adding "GitHub" to p3.sources
        { id: "gh-u1", name: "org/unique-app", email: "u@example.com", links: [{ name: "Stripe", tag: undefined, manual: true, account: "s@example.com" }, { name: "Stripe", tag: "" }] },
        // Second incoming with same slug in same batch -> p3 now has "GitHub", so appends!
        { id: "gh-u2", name: "other/unique-app", email: "u2@example.com", links: [{ name: "GitHub" }] },
      ],
      bills: [
        { id: "ign1", provider: "Vercel", amount: 10, approved: false, projectIds: [] },
        { id: "b1", provider: "OpenAI", period: "once", approved: false, projectIds: [] },
        // Duplicate ID in same batch backfills amount & period
        { id: "b1", provider: "OpenAI", amount: 25, currency: "USD", period: "month", kind: "subscription", approved: false, projectIds: [] },
      ],
      skipped: 0,
    },
    "GitHub",
    "dev@example.com",
  );

  assert.equal(next.projects.length, 5);
  assert.equal(next.projects[2].id, "p3");
  assert.deepEqual(next.projects[2].sources, ["Project folder", "GitHub"]);
  // Undefined and "" tags stay distinct, while matching undefined tag promotes manual and backfills account
  assert.equal(next.projects[2].links.length, 2);
  assert.equal(next.projects[2].links[0].manual, true);
  assert.equal(next.projects[2].links[0].account, "s@example.com");
  assert.equal(next.projects[2].links[1].tag, "");
  // Ignored bill skipped, duplicate intra-batch bill backfilled
  assert.equal(next.bills.length, 1);
  assert.equal(next.bills[0].id, "b1");
  assert.equal(next.bills[0].amount, 25);
  assert.equal(next.bills[0].period, "month");
});
test("formatMoney caches Intl.NumberFormat instances and falls back on invalid currency", async () => {
  const { formatMoney, moneyFormatters } = await import("../src/format.mjs");
  moneyFormatters.clear();

  assert.equal(formatMoney(1234.5, "USD"), "$1,234.50");
  const usdFmt = moneyFormatters.get("USD");
  assert.ok(usdFmt instanceof Intl.NumberFormat);
  assert.equal(formatMoney(0, "USD"), "$0.00");
  assert.equal(moneyFormatters.get("USD"), usdFmt);

  assert.equal(formatMoney(42.1, "INVALID_CODE"), "INVALID_CODE 42.10");
  assert.equal(moneyFormatters.get("INVALID_CODE"), null);
  assert.equal(formatMoney(9, "INVALID_CODE"), "INVALID_CODE 9.00");
});
test("App splits views and modals into React.memo components with lazy mounting", () => {
  const src = require("node:fs").readFileSync(
    path.join(__dirname, "..", "src", "app.jsx"),
    "utf8",
  );
  for (const name of [
    "MapView",
    "ProjectSidebar",
    "ProjectsPage",
    "BillsPage",
    "ConnectionsPage",
    "AppModals",
  ]) {
    assert.match(
      src,
      new RegExp(`const ${name} = memo\\(function ${name}`),
      `Expected ${name} to be wrapped in React.memo`,
    );
  }
  // Ensure App itself does not eagerly call Bills/Projects/Modal derivations
  const appStart = src.indexOf("export function App(");
  assert.ok(appStart > 0);
  const appBody = src.slice(appStart);
  assert.doesNotMatch(appBody, /\brenewalGroups\(/);
  assert.doesNotMatch(appBody, /\bduplicateProjectCandidates\(/);
  assert.doesNotMatch(appBody, /\bbuildRepeatReceiptIndex\(/);
  assert.doesNotMatch(appBody, /\btotalsByEmail\(/);
});

export const empty = () => ({
  projects: [],
  bills: [],
  budget: 0,
  currency: "USD",
  history: [],
  ignored: [],
  storeFingerprints: true,
});
export const unique = (a) => [...new Set(a)];
export const slug = (name = "") =>
  String(name)
    .replace(/^[^/]+\//, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
const isBillable = (b) => {
  const kind = b.kind || (b.period === "once" ? "purchase" : "subscription");
  return !["signup", "trial", "notice"].includes(kind);
};
export function renewalGroups(bills = []) {
  const groups = new Map();
  for (const b of bills) {
    if (!isBillable(b)) continue;
    const provider = String(b.provider || "").trim();
    const email = String(b.email || "").trim().toLowerCase();
    if (!provider) continue;
    const key = provider.toLowerCase() + "::" + email;
    if (!groups.has(key))
      groups.set(key, { key, provider, email, bills: [] });
    groups.get(key).bills.push(b);
  }
  return [...groups.values()]
    .filter((g) => g.bills.length >= 2)
    .map((g) => {
      const sorted = [...g.bills].sort((a, b) =>
        String(b.date || "").localeCompare(String(a.date || "")),
      );
      return {
        ...g,
        bills: sorted,
        approved: sorted.filter((b) => b.approved).length,
        pending: sorted.filter((b) => !b.approved).length,
        latestDate: sorted[0]?.date || "",
      };
    });
}
export function isRepeatReceipt(bill, bills = []) {
  if (!bill || bill.approved || !isBillable(bill)) return false;
  const provider = String(bill.provider || "").trim().toLowerCase();
  const email = String(bill.email || "").trim().toLowerCase();
  if (!provider || !email) return false;
  return bills.some(
    (b) =>
      b.id !== bill.id &&
      isBillable(b) &&
      String(b.provider || "").trim().toLowerCase() === provider &&
      String(b.email || "").trim().toLowerCase() === email &&
      (b.approved ? b.period !== "once" : true),
  );
}
export function buildRepeatReceiptIndex(bills = []) {
  const byProvider = new Map();
  for (const b of bills) {
    if (!b || !isBillable(b)) continue;
    if (b.approved && b.period === "once") continue;
    const provider = String(b.provider || "").trim().toLowerCase();
    const email = String(b.email || "").trim().toLowerCase();
    if (!provider || !email) continue;
    let byEmail = byProvider.get(provider);
    if (!byEmail) {
      byEmail = new Map();
      byProvider.set(provider, byEmail);
    }
    const entry = byEmail.get(email);
    if (!entry) {
      byEmail.set(email, { firstId: b.id, hasMultipleIds: false });
    } else if (!entry.hasMultipleIds && entry.firstId !== b.id) {
      entry.hasMultipleIds = true;
    }
  }
  return {
    has(bill) {
      if (!bill || bill.approved || !isBillable(bill)) return false;
      const provider = String(bill.provider || "").trim().toLowerCase();
      const email = String(bill.email || "").trim().toLowerCase();
      if (!provider || !email) return false;
      const entry = byProvider.get(provider)?.get(email);
      if (!entry) return false;
      return entry.hasMultipleIds || entry.firstId !== bill.id;
    },
  };
}
export function totalsByEmail(d) {
  const totals = new Map();
  const bills = d?.bills || [];
  const currency = d?.currency;
  for (const b of bills) {
    if (
      !b.approved ||
      (b.kind && b.kind !== "subscription") ||
      b.currency !== currency ||
      b.period === "once" ||
      !b.email
    )
      continue;
    const monthly = b.amount / (b.period === "year" ? 12 : 1);
    totals.set(b.email, (totals.get(b.email) || 0) + monthly);
  }
  return totals;
}
export function duplicateProjectCandidates(projects = []) {
  const map = new Map();
  for (const p of projects) {
    const s = slug(p.name);
    if (!s) continue;
    if (!map.has(s)) map.set(s, []);
    map.get(s).push(p);
  }
  return [...map.values()].filter((group) => group.length >= 2);
}
function mergeLinks(existing = [], incoming = []) {
  const out = [];
  const byName = new Map();
  const add = (l) => {
    if (!l || !l.name) return;
    let byTag = byName.get(l.name);
    if (!byTag) {
      byTag = new Map();
      byName.set(l.name, byTag);
    }
    const idx = byTag.get(l.tag);
    if (idx === undefined) {
      byTag.set(l.tag, out.length);
      out.push({ ...l });
    } else {
      if (l.manual) out[idx].manual = true;
      if (!out[idx].account && l.account) out[idx].account = l.account;
    }
  };
  for (const l of existing) add(l);
  for (const l of incoming) add(l);
  return out;
}
export function mergeProjects(d, targetId, sourceId) {
  if (targetId === sourceId) return d;
  const target = d.projects.find((p) => p.id === targetId);
  const source = d.projects.find((p) => p.id === sourceId);
  if (!target || !source) return d;
  const nextIcon = target.icon || source.icon || "";
  const nextPreset = target.iconPreset || source.iconPreset;
  const nextColor = target.iconColor || source.iconColor;
  const nextManual = Boolean(
    target.iconManual || (source.iconManual && !target.icon),
  );
  const merged = {
    ...target,
    email: target.email || source.email || "",
    links: mergeLinks(target.links, source.links),
    sources: unique([...(target.sources || []), ...(source.sources || [])]),
    ...(nextIcon ? { icon: nextIcon } : {}),
    ...(nextManual ? { iconManual: true } : {}),
    ...(nextPreset ? { iconPreset: nextPreset } : {}),
    ...(nextColor ? { iconColor: nextColor } : {}),
  };
  return {
    ...d,
    projects: d.projects
      .filter((p) => p.id !== sourceId)
      .map((p) => (p.id === targetId ? merged : p)),
    bills: d.bills.map((b) =>
      b.projectIds.includes(sourceId)
        ? {
            ...b,
            projectIds: unique(
              b.projectIds.map((id) => (id === sourceId ? targetId : id)),
            ),
          }
        : b,
    ),
  };
}
export function stripFingerprints(d) {
  return {
    ...d,
    projects: d.projects.map((p) => ({
      ...p,
      links: p.links.map(({ tag, ...rest }) => rest),
    })),
  };
}
export const services = (p, d) =>
  unique([
    ...p.links.map((l) => l.name),
    ...d.bills
      .filter(
        (b) => b.approved && b.kind !== "notice" && b.projectIds.includes(p.id),
      )
      .map((b) => b.provider),
  ]);
export function serviceAccounts(p, name, d) {
  const linkAccounts = (p?.links || [])
    .filter((l) => l.name === name && l.account)
    .map((l) => l.account);
  const linkedBillEmails = (d?.bills || [])
    .filter((b) => b.provider === name && b.projectIds.includes(p?.id) && b.email)
    .map((b) => b.email);
  const accounts = unique([...linkAccounts, ...linkedBillEmails]);
  let hint = "";
  if (!accounts.length) {
    const providerEmails = unique(
      (d?.bills || [])
        .filter((b) => b.provider === name && b.email)
        .map((b) => b.email),
    );
    if (providerEmails.length === 1) hint = providerEmails[0];
  }
  return { accounts, hint };
}
export function projectAccounts(p, d) {
  const linkedBillEmails = (d?.bills || [])
    .filter((b) => b.projectIds.includes(p?.id) && b.email)
    .map((b) => b.email);
  return unique(
    [
      p?.email,
      ...(p?.links || []).map((l) => l.account),
      ...linkedBillEmails,
    ].filter(Boolean),
  );
}
export function setServiceAccount(d, projectId, serviceName, account) {
  const value = String(account || "").trim();
  return {
    ...d,
    projects: d.projects.map((p) => {
      if (p.id !== projectId) return p;
      const hasMatch = p.links.some((l) => l.name === serviceName);
      const links = hasMatch
        ? p.links.map((l) => {
            if (l.name !== serviceName) return l;
            if (!value) {
              const { account: _drop, ...rest } = l;
              return rest;
            }
            return { ...l, account: value };
          })
        : value
          ? [...p.links, { name: serviceName, manual: true, account: value }]
          : p.links;
      return { ...p, links };
    }),
  };
}
export function suggest(b, projects) {
  return projects
    .filter((p) => p.links.some((l) => l.name === b.provider))
    .sort((a, c) => Number(c.email === b.email) - Number(a.email === b.email));
}
export function total(d, p, provider, exclusive = false) {
  return d.bills.reduce((sum, b) => {
    if (
      !b.approved ||
      (b.kind && b.kind !== "subscription") ||
      b.currency !== d.currency ||
      b.period === "once" ||
      (provider && b.provider !== provider) ||
      (p && !b.projectIds.includes(p.id)) ||
      (exclusive && b.projectIds.length !== 1)
    )
      return sum;
    return (
      sum +
      b.amount / (b.period === "year" ? 12 : 1) / (p ? b.projectIds.length : 1)
    );
  }, 0);
}
export function buildWorkspaceIndex(d) {
  const projects = d?.projects || [];
  const bills = d?.bills || [];
  const currency = d?.currency;

  const projectIndexById = new Map();
  const serviceSetByProjectId = new Map();
  const linkAccountsByProjectId = new Map();
  const serviceLinkAccountsByProject = new Map();
  const billEmailsByProjectId = new Map();
  const billEmailsByProjectService = new Map();
  const projectSummaryById = new Map();

  for (let idx = 0; idx < projects.length; idx++) {
    const p = projects[idx];
    if (!projectIndexById.has(p.id)) projectIndexById.set(p.id, idx);
    const serviceSet = new Set();
    const linkAccts = [];
    const svcLinkAccts = new Map();
    for (const l of p.links || []) {
      serviceSet.add(l.name);
      if (l.account) {
        linkAccts.push(l.account);
        let acctSet = svcLinkAccts.get(l.name);
        if (!acctSet) {
          acctSet = new Set();
          svcLinkAccts.set(l.name, acctSet);
        }
        acctSet.add(l.account);
      }
    }
    serviceSetByProjectId.set(p.id, serviceSet);
    linkAccountsByProjectId.set(p.id, linkAccts);
    serviceLinkAccountsByProject.set(p.id, svcLinkAccts);
    billEmailsByProjectId.set(p.id, []);
    billEmailsByProjectService.set(p.id, new Map());
    projectSummaryById.set(p.id, {
      hasApprovedCost: false,
      monthlyTotal: 0,
      exclusiveMonthlyTotal: 0,
      hasPendingBill: false,
      approvedServices: new Set(),
      monthlyByService: new Map(),
    });
  }

  const providerEmails = new Map();
  const pendingBillProviders = new Set();
  let monthlyTotal = 0;

  for (const b of bills) {
    if (b.provider && b.email) {
      let emails = providerEmails.get(b.provider);
      if (!emails) {
        emails = new Set();
        providerEmails.set(b.provider, emails);
      }
      emails.add(b.email);
    }

    if (!b.approved && isBillable(b)) {
      pendingBillProviders.add(b.provider);
    }

    const isApprovedRecurringInCurrency =
      Boolean(b.approved) && b.period !== "once" && b.currency === currency;
    const isCountedSubscription =
      isApprovedRecurringInCurrency && (!b.kind || b.kind === "subscription");
    const billMonthly = isCountedSubscription
      ? b.amount / (b.period === "year" ? 12 : 1)
      : 0;
    if (isCountedSubscription) monthlyTotal += billMonthly;

    const rawPids = b.projectIds;
    if (!rawPids || !rawPids.length) continue;
    const pids = rawPids.length === 1 ? rawPids : unique(rawPids);
    const share = isCountedSubscription ? billMonthly / rawPids.length : 0;
    const isExclusive = isCountedSubscription && rawPids.length === 1;
    const addsService = Boolean(b.approved) && b.kind !== "notice";

    for (const pid of pids) {
      const summary = projectSummaryById.get(pid);
      if (!summary) continue;

      if (addsService) {
        serviceSetByProjectId.get(pid).add(b.provider);
      }

      if (b.email) {
        billEmailsByProjectId.get(pid).push(b.email);
        if (b.provider) {
          const bySvc = billEmailsByProjectService.get(pid);
          let list = bySvc.get(b.provider);
          if (!list) {
            list = [];
            bySvc.set(b.provider, list);
          }
          list.push(b.email);
        }
      }

      if (isApprovedRecurringInCurrency) {
        summary.hasApprovedCost = true;
        summary.approvedServices.add(b.provider);
      }

      if (isCountedSubscription) {
        summary.monthlyTotal += share;
        if (isExclusive) summary.exclusiveMonthlyTotal += billMonthly;
        summary.monthlyByService.set(
          b.provider,
          (summary.monthlyByService.get(b.provider) || 0) + share,
        );
      }
    }
  }

  const providerHintByService = new Map();
  for (const [provider, emails] of providerEmails) {
    if (emails.size === 1) {
      for (const only of emails) providerHintByService.set(provider, only);
    }
  }

  const servicesByProjectId = new Map();
  const projectsByService = new Map();
  const accountsByProjectId = new Map();
  const serviceAccountsByProject = new Map();
  const searchTextByProjectId = new Map();

  for (const p of projects) {
    const pServices = [...serviceSetByProjectId.get(p.id)];
    servicesByProjectId.set(p.id, pServices);

    const summary = projectSummaryById.get(p.id);
    const svcLinkAccts = serviceLinkAccountsByProject.get(p.id);
    const svcBillEmails = billEmailsByProjectService.get(p.id);
    const svcAcctsMap = new Map();

    for (const svc of pServices) {
      let svcProjects = projectsByService.get(svc);
      if (!svcProjects) {
        svcProjects = [];
        projectsByService.set(svc, svcProjects);
      }
      svcProjects.push(p);

      if (!summary.hasPendingBill && pendingBillProviders.has(svc)) {
        summary.hasPendingBill = true;
      }

      const linkSet = svcLinkAccts.get(svc);
      const billList = svcBillEmails.get(svc);
      const accounts =
        linkSet || billList
          ? unique([...(linkSet || []), ...(billList || [])])
          : [];
      const hint = accounts.length ? "" : providerHintByService.get(svc) || "";
      svcAcctsMap.set(svc, { accounts, hint });
    }
    serviceAccountsByProject.set(p.id, svcAcctsMap);

    const pAccounts = unique(
      [
        p.email,
        ...linkAccountsByProjectId.get(p.id),
        ...billEmailsByProjectId.get(p.id),
      ].filter(Boolean),
    );
    accountsByProjectId.set(p.id, pAccounts);

    searchTextByProjectId.set(
      p.id,
      [p.name, p.email, ...pServices, ...pAccounts]
        .filter(Boolean)
        .join(" ")
        .toLowerCase(),
    );
  }

  return {
    projectIndexById,
    servicesByProjectId,
    projectsByService,
    accountsByProjectId,
    serviceAccountsByProject,
    providerHintByService,
    pendingBillProviders,
    projectSummaryById,
    searchTextByProjectId,
    monthlyTotal,
  };
}
export function merge(d, result, source, email) {
  const projects = [...d.projects],
    bills = [...d.bills];
  const projectIndexById = new Map();
  const projectSlugBuckets = source ? new Map() : null;
  for (let idx = 0; idx < projects.length; idx++) {
    const x = projects[idx];
    if (!projectIndexById.has(x.id)) projectIndexById.set(x.id, idx);
    if (projectSlugBuckets) {
      const s = slug(x.name);
      if (s) {
        let bucket = projectSlugBuckets.get(s);
        if (!bucket) {
          bucket = [];
          projectSlugBuckets.set(s, bucket);
        }
        bucket.push(idx);
      }
    }
  }
  for (const p of result.projects || []) {
    const incomingSources = unique([
      ...(p.sources || []),
      ...(source ? [source] : []),
    ]);
    let i = projectIndexById.has(p.id) ? projectIndexById.get(p.id) : -1;
    let pSlug = "";
    if (i < 0 && projectSlugBuckets) {
      pSlug = slug(p.name);
      if (pSlug) {
        const bucket = projectSlugBuckets.get(pSlug);
        if (bucket) {
          let matchIdx = -1;
          let matchCount = 0;
          for (const idx of bucket) {
            if (!(projects[idx].sources || []).includes(source)) {
              matchIdx = idx;
              matchCount++;
              if (matchCount > 1) break;
            }
          }
          if (matchCount === 1) i = matchIdx;
        }
      }
    }
    if (i < 0) {
      const idx = projects.length;
      projects.push(
        incomingSources.length ? { ...p, sources: incomingSources } : p,
      );
      if (!projectIndexById.has(p.id)) projectIndexById.set(p.id, idx);
      if (projectSlugBuckets) {
        const s = pSlug || slug(p.name);
        if (s) {
          let bucket = projectSlugBuckets.get(s);
          if (!bucket) {
            bucket = [];
            projectSlugBuckets.set(s, bucket);
          }
          bucket.push(idx);
        }
      }
    } else {
      const existing = projects[i];
      const mergedSources = unique([
        ...(existing.sources || []),
        ...incomingSources,
      ]);
      const nextIcon = existing.iconManual
        ? existing.icon
        : p.icon || existing.icon;
      projects[i] = {
        ...p,
        id: existing.id,
        name: existing.name,
        email: existing.email || p.email || "",
        links: mergeLinks(existing.links, p.links),
        ...(mergedSources.length ? { sources: mergedSources } : {}),
        ...(nextIcon ? { icon: nextIcon } : {}),
        ...(existing.iconManual ? { iconManual: true } : {}),
        ...(existing.iconPreset ? { iconPreset: existing.iconPreset } : {}),
        ...(existing.iconColor ? { iconColor: existing.iconColor } : {}),
      };
    }
  }
  const ignoredSet = new Set(d.ignored || []);
  const billIndexById = new Map();
  for (let idx = 0; idx < bills.length; idx++) {
    const x = bills[idx];
    if (!billIndexById.has(x.id)) billIndexById.set(x.id, idx);
  }
  for (const b of result.bills || []) {
    if (ignoredSet.has(b.id)) continue;
    const idx = billIndexById.has(b.id) ? billIndexById.get(b.id) : -1;
    if (idx < 0) {
      billIndexById.set(b.id, bills.length);
      bills.push(b);
    } else if (!bills[idx].approved) {
      const existing = bills[idx];
      const needsAmount = existing.amount == null && b.amount != null;
      const needsPeriod = existing.period === "once" && b.period && b.period !== "once";
      if (needsAmount || needsPeriod) {
        bills[idx] = {
          ...existing,
          ...(needsAmount ? { amount: b.amount, currency: b.currency } : {}),
          ...(needsPeriod ? { period: b.period } : {}),
          ...(b.kind ? { kind: b.kind } : {}),
        };
      }
    }
  }
  const count = bills.length - d.bills.length;
  return {
    ...d,
    projects,
    bills,
    history: [
      {
        source,
        email,
        count: result.projects?.length ?? count,
        type: result.projects ? "projects" : "new items",
        date: new Date().toLocaleDateString(),
        skipped: result.skipped,
      },
      ...d.history,
    ].slice(0, 100),
  };
}
export function sample() {
  const projects = [
    "Bloom Studio",
    "Field Notes",
    "Orbit Shop",
    "Daily Brew",
  ].map((name, i) => ({
    id: String(i),
    name,
    email: i % 2 ? "lee@example.com" : "studio@example.com",
    links: [
      ["Vercel", "Supabase", "Resend", "OpenAI", "Stripe", "GitHub"],
      ["OpenAI", "Vercel", "Netlify"],
      ["Shopify", "Stripe", "Resend"],
      ["Figma", "Cloudflare"],
    ][i].map((name) => ({
      name,
      tag: name === "OpenAI" ? "example" : undefined,
    })),
  }));
  const bills = [
    ["Vercel", 20, "0"],
    ["Supabase", 25, "0"],
    ["Resend", 0, "0"],
    ["OpenAI", 36, "01"],
    ["Stripe", 0, "0"],
    ["GitHub", 4, "0"],
    ["Netlify", 9, "1"],
    ["Shopify", 39, "2"],
    ["Figma", 12, "3"],
    ["Cloudflare", 5, "3"],
    ["Resend", 15, "2"],
  ].map(([provider, amount, ids], i) => ({
    id: "b" + i,
    provider,
    amount,
    currency: "USD",
    approved: i !== 10,
    projectIds: ids.split(""),
    period: "month",
    email: projects[ids[0]].email,
    date: new Date().toISOString().slice(0, 10),
  }));
  return { ...empty(), projects, bills, budget: 200 };
}

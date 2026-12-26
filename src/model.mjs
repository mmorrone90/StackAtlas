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
  for (const l of [...existing, ...incoming]) {
    if (!l || !l.name) continue;
    const idx = out.findIndex((x) => x.name === l.name && x.tag === l.tag);
    if (idx < 0) out.push({ ...l });
    else {
      if (l.manual) out[idx].manual = true;
      if (!out[idx].account && l.account) out[idx].account = l.account;
    }
  }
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
export function merge(d, result, source, email) {
  const projects = [...d.projects],
    bills = [...d.bills];
  for (const p of result.projects || []) {
    const incomingSources = unique([
      ...(p.sources || []),
      ...(source ? [source] : []),
    ]);
    let i = projects.findIndex((x) => x.id === p.id);
    if (i < 0 && source) {
      const s = slug(p.name);
      if (s) {
        const matches = projects
          .map((x, idx) => ({ x, idx }))
          .filter(
            ({ x }) =>
              slug(x.name) === s && !(x.sources || []).includes(source),
          );
        if (matches.length === 1) i = matches[0].idx;
      }
    }
    if (i < 0)
      projects.push(
        incomingSources.length ? { ...p, sources: incomingSources } : p,
      );
    else {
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
  for (const b of result.bills || []) {
    if (d.ignored.includes(b.id)) continue;
    const idx = bills.findIndex((x) => x.id === b.id);
    if (idx < 0) {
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

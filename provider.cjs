const { Resolver } = require("node:dns").promises;
const { domainToASCII } = require("node:url");
const routes = [
  ["Zoho Europe", /^(?:mx[0-9]*\.)?zoho\.eu$/],
  ["Zoho", /^(?:mx[0-9]*\.)?zoho\.(?:com|in|com\.au|jp|ca|sa|com\.cn)$/],
  [
    "Google",
    /^(?:(?:alt\d+\.)?aspmx\.l\.google\.com|aspmx\d+\.googlemail\.com|smtp\.google\.com|gmail\.com|googlemail\.com)$/,
  ],
  [
    "Microsoft",
    /(?:^|\.)mail\.protection\.outlook\.com$|^(?:hotmail|outlook|live|msn)\.com$/,
  ],
  ["iCloud", /^(?:icloud\.com|me\.com|mac\.com|mx\d+\.mail\.icloud\.com)$/],
  ["Yahoo", /(?:^|\.)yahoo\.com$|(?:^|\.)yahoodns\.net$/],
  ["Fastmail", /^(?:fastmail\.com|in[12]?-smtp\.messagingengine\.com)$/],
  ["AOL", /^aol\.com$/],
  [
    "Proton",
    /^(?:proton\.me|protonmail\.com|pm\.me|mail(?:sec)?\.protonmail\.ch)$/,
  ],
];
const match = (host) =>
  routes.find(([, pattern]) =>
    pattern.test(host.toLowerCase().replace(/\.$/, "")),
  )?.[0];
async function detect(address, lookup) {
  const email = String(address).trim();
  if (!/^[^@\s]+@[^@\s]+$/.test(email) || email.length > 254)
    return { invalid: true };
  const domain = domainToASCII(email.split("@")[1]).toLowerCase();
  if (!/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(domain))
    return { invalid: true };
  const direct = match(domain);
  if (direct) return { provider: direct };
  try {
    const records = await (lookup
      ? lookup(domain)
      : new Resolver({ timeout: 2500, tries: 2 }).resolveMx(domain + "."));
    const best = Math.min(...records.map((r) => r.priority));
    const names = new Set(
      records.filter((r) => r.priority === best).map((r) => match(r.exchange)),
    );
    return { provider: names.size === 1 ? [...names][0] || null : null };
  } catch {
    return { provider: null };
  }
}
module.exports = { detect };

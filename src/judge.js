// Decides what each filing really is: YES, NO or REVIEW, always with a reason.
export const SETTINGS = {
  smallRound: 100_000, // below this, a person should look
  unbelievable: 10_000_000_000, // offers above this are treated as unreliable
  manyFilings: 3, // this many filings by one company in the period looks odd
};

const STARTUP_INDUSTRIES = new Set([
  'Biotechnology', 'Pharmaceuticals', 'Other Health Care', 'Health Insurance', 'Computers', 'Telecommunications',
  'Other Technology', 'Manufacturing', 'Business Services', 'Energy Conservation', 'Environmental Services', 'Other Energy',
]);
const PROPERTY = new Set(['Commercial', 'Residential', 'Construction', 'REITS and Finance', 'Other Real Estate']);
const FUND_NAME = /\b(funds?|spv|syndicate|feeder|a series of|joint venture)\b/i;

export const dollars = (amount) => '$' + amount.toLocaleString('en-US');

/** $53,269,947 becomes $53.3M, as in the main sheet. */
export function shortAmount(amount) {
  for (const [size, letter] of [[1e9, 'B'], [1e6, 'M'], [1e3, 'K']]) {
    const value = Math.round((amount / size) * 10) / 10;
    if (value >= 1) return `$${value}${letter}`;
  }
  return `$${amount}`;
}

const daysBetween = (from, to) => (Date.parse(to) - Date.parse(from)) / 86_400_000;

export function judge(filing, { filed, filingsByCompany = 1, listed = false }) {
  const no = (reason) => ({ answer: 'NO', reason });
  const f = filing;
  if (!f.live) return no('Test filing, not real');
  if (f.amendment) return no('Update to an earlier filing' + (f.amends ? ` (${f.amends})` : ''));
  if (f.industry === 'Pooled Investment Fund' || f.exemptions.some((code) => code.startsWith('3C')))
    return no('Investment fund, not a startup' + (f.fundType ? ` (${f.fundType})` : ''));
  if (PROPERTY.has(f.industry)) return no('Real estate');
  if (f.industry === 'Oil and Gas') return no('Oil and gas project');
  if (f.securities.includes('Tenant-in-common') || f.securities.includes('Mineral property')) return no('Property or mineral interests');
  if (f.merger) return no('Part of a merger or acquisition');
  if (!f.sold && f.offered >= SETTINGS.unbelievable) return no(`Not believable: offers ${dollars(f.offered)} with nothing raised`);
  if (f.sold === 0) return no('No money raised yet');
  if (listed) return no('Company is on the stock market');
  if (f.securities.length === 1 && f.securities[0] === 'Debt') return no('Debt only');

  const doubts = [];
  if (f.sold === null) doubts.push(`Amount raised is unclear ("${f.soldAsFiled}")`);
  if (f.sold && f.investorCount === '0') doubts.push('It reports money raised but no investors');
  if (f.amountNote) doubts.push(`The company adds: "${f.amountNote}"`);
  if (f.sold !== null && f.offered !== null && f.sold > f.offered) doubts.push('Raised more than it offered');
  if (f.sold >= SETTINGS.unbelievable) doubts.push('The amount is not believable');
  if (filingsByCompany >= SETTINGS.manyFilings) doubts.push(`${filingsByCompany} filings by this company in the period`);
  else if (filingsByCompany === 2) doubts.push('2 filings by this company; may be one round');
  if (!STARTUP_INDUSTRIES.has(f.industry)) doubts.push(`Industry is "${f.industry || 'blank'}"`);
  if (/partnership/i.test(f.entityType)) doubts.push('It is a partnership');
  if (FUND_NAME.test(f.name)) doubts.push('The name sounds like a fund');
  if (f.sold !== null && f.sold < SETTINGS.smallRound) doubts.push(`Small amount: ${dollars(f.sold)}`);
  if (f.firstSale && daysBetween(f.firstSale, filed) > 365) doubts.push(`First sale was long ago, on ${f.firstSale}`);
  if (doubts.length) return { answer: 'REVIEW', reason: doubts.join('. ') };
  return { answer: 'YES', reason: `Raised ${dollars(f.sold)}: ${[...f.securities.filter((s) => s !== 'Other' || !f.otherSecurity), f.otherSecurity].filter(Boolean).join(', ') || 'type not given'}` };
}

/** Judges a whole period at once, because some doubts only show when filings are compared. */
export function judgeAll(entries, listedCiks) {
  const perCompany = new Map(), perManager = new Map();
  // One person filing for many LLCs is selling one property or project per LLC, not running many startups.
  const manager = ({ filing: f }) => (/limited liability/i.test(f.entityType) && f.people[0] ? `${f.people[0]}|${f.city}` : '');
  for (const entry of entries) {
    if (entry.filing.amendment) continue;
    perCompany.set(entry.filing.cik, (perCompany.get(entry.filing.cik) ?? 0) + 1);
    if (manager(entry)) perManager.set(manager(entry), (perManager.get(manager(entry)) ?? new Set()).add(entry.filing.cik));
  }
  return entries.map((entry) => {
    const result = judge(entry.filing, { filed: entry.filed, filingsByCompany: perCompany.get(entry.filing.cik), listed: listedCiks.has(entry.filing.cik) });
    const together = perManager.get(manager(entry))?.size ?? 0;
    return { ...entry, ...(result.answer !== 'NO' && together >= SETTINGS.manyFilings ? { answer: 'NO', reason: `One of ${together} LLCs filed by the same person, so a property or project deal` } : result) };
  }).sort((a, b) => b.filed.localeCompare(a.filed) || (b.filing.sold ?? 0) - (a.filing.sold ?? 0));
}

const US = new Set(('AL AK AZ AR CA CO CT DE DC FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA ' +
  'RI SC SD TN TX UT VT VA WA WV WI WY PR').split(' '));
const tidy = (words) =>
  words !== words.toUpperCase() ? words : words.toLowerCase().replace(/(^|[\s\-'.(])(\p{L})/gu, (_, gap, letter) => gap + letter.toUpperCase()).replace(/ Of /g, ' of ');

export const headquarters = (f) =>
  [tidy(f.city), tidy(f.regionName), US.has(f.region) ? 'United States' : ''].filter(Boolean).join(', ');

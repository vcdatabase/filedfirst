// Puts the SEC filing, the announcements and the company's own site side by side, and says whether they agree.
import { writeAmount } from './values.js';
import { dollars, headquarters, shortAmount } from './judge.js';
import { nameKey, plain, shortKey, withoutSuffix } from './names.js';
import { folderPath, filingPath } from './paths.js';
import { publicUrl } from './sec.js';
import { sectors } from './sectors.js';

const DAY = 86_400_000;
const days = (from, to) => Math.abs(Date.parse(to) - Date.parse(from)) / DAY;
const NEAR = 0.1; // amounts within 10% count as the same
const RANK = { company: 0, news: 1, copy: 2, sheet: 3 }; // sheet: a raise you already have. It was read from the same announcement, so it is not extra proof
const same = (a, b) => Math.abs(a - b) <= NEAR * Math.max(a, b);

/** Articles about one raise, from any number of sites, become one group. The company's own announcement comes first. */
export function groupNews(deals) {
  const groups = [];
  for (const deal of [...deals].sort((a, b) => RANK[a.kind] - RANK[b.kind] || a.date.localeCompare(b.date))) {
    const group = groups.find((g) => nameKey(g[0].company) === nameKey(deal.company) && days(g[0].date, deal.date) <= 30 &&
      !(g[0].amount && deal.amount && g[0].round && deal.round && g[0].round !== deal.round));
    if (group) group.push(deal);
    else groups.push([deal]);
  }
  return groups;
}

const peopleIn = (filing) => filing.people.map((person) => person.replace(/\s*\(.*\)$/, ''));

/** Is this announcement about the company in this filing? A shared name alone is never enough. */
export function matches(filing, filed, group) {
  const exact = group.some((deal) => nameKey(deal.company) === nameKey(filing.name));
  if (!exact && !group.some((deal) => shortKey(deal.company) === shortKey(filing.name))) return null;
  if (days(filed, group[0].date) > 75) return null;
  const text = plain(group.map((deal) => deal.text ?? '').join(' '));
  const proofs = [];
  const person = peopleIn(filing).find((name) => {
    const words = plain(name).split(' ');
    return words.length > 1 && ` ${text} `.includes(` ${words[0]} ${words.at(-1)} `);
  });
  if (person) proofs.push(`${person} is named in both`);
  const city = plain(filing.city);
  if (city && group.some((deal) => plain(deal.place).startsWith(city) || ` ${text} `.includes(` ${city} `))) proofs.push(`both say ${filing.city}`);
  const amount = group.find((deal) => deal.amount?.currency === '$')?.amount.value;
  if (amount && filing.sold && same(amount, filing.sold)) proofs.push('the amounts agree');
  return { sure: exact ? proofs.length > 0 : proofs.length > 1, proofs };
}

/** Decides the status of one raise. */
export function check(filing, group, match) {
  if (!group?.length) return { status: 'Filed', note: 'Only the SEC filing was found' };
  const named = [...new Set(group.map((deal) => deal.source))].join(', ');
  const outside = group.filter((deal) => deal.kind !== 'copy' && deal.kind !== 'sheet'), independent = outside.length ? outside : group.filter((deal) => deal.kind === 'sheet');
  const amounts = independent.filter((deal) => deal.amount);
  const clash = amounts.find((deal) => deal.amount.currency === amounts[0].amount.currency && !same(deal.amount.value, amounts[0].amount.value));
  if (clash) return { status: 'Review', note: `${amounts[0].source} says ${writeAmount(amounts[0].amount)} but ${clash.source} says ${writeAmount(clash.amount)}` };
  if (!filing) {
    const doubt = independent.every((deal) => deal.doubt) && group.find((deal) => deal.doubt)?.doubt;
    return doubt ? { status: 'Review', note: `${doubt} (${named})` } : { status: 'Announced', note: `Announced (${named}). No SEC filing found yet` };
  }
  if (!match.sure) return { status: 'Review', note: `${named} has an announcement by a company with ${nameKey(group[0].company) === nameKey(filing.name) ? 'the same' : 'a similar'} name, but nothing else proves it is this one` };
  const amount = group.find((deal) => deal.amount)?.amount;
  if (!amount) return { status: 'Confirmed', note: `Filing and announcement agree on the raise (${match.proofs.join('; ')}). Only the filing gives the amount` };
  if (amount.currency !== '$') return { status: 'Review', note: `Announced as ${writeAmount(amount)}; the filing says ${dollars(filing.sold ?? 0)}. Different currencies` };
  if (filing.sold && same(amount.value, filing.sold)) return { status: 'Confirmed', note: `Filing and announcement agree (${match.proofs.join('; ')})` };
  return { status: 'Review', note: `The announcement says ${writeAmount(amount)} but the filing says ${filing.sold === null ? 'an unclear amount' : dollars(filing.sold)}. The filing may cover only part of the round` };
}

const first = (values) => values.find(Boolean) ?? '';
const niceName = (name) => {
  const text = withoutSuffix(name);
  return text === text.toUpperCase() && text.length > 5 ? text.toLowerCase().replace(/(^|[\s\-.])(\p{L})/gu, (_, gap, letter) => gap + letter.toUpperCase()) : text;
};

/** One raise, ready for the spreadsheet. entry: judged filing or null. site: from readCompany or null. */
export function combine({ entry, group = [], match = null, site = null }) {
  const filing = entry?.filing ?? null;
  const raiseDate = filing ? entry.filed : group[0].date;
  const evidence = [];
  const note = (column, value, text, url) => value && evidence.push({ column, value: String(value), text, url });

  // Funding news on the company's own site: near this raise it is a source, otherwise it is an earlier round.
  const isThisRound = (deal) => deal.date && days(deal.date, raiseDate) <= 75 && !(deal.amount && filing?.sold && group.length === 0 && deal.amount.currency === '$' && deal.amount.value < filing.sold * 0.5);
  const news = site?.news ?? [];
  const known = new Set(group.map((deal) => deal.url));
  const all = [...group, ...news.filter((deal) => isThisRound(deal) && !known.has(deal.url))].sort((a, b) => RANK[a.kind] - RANK[b.kind]);
  const older = news.filter((deal) => !isThisRound(deal));
  if (filing && all.length > group.length) match = { sure: true, proofs: [...(match?.proofs ?? []), 'the announcement is on the company\'s own website'] };

  const { status, note: statusNote } = check(filing, all, match);
  const use = filing && match && !match.sure ? [] : all; // an unproven match never fills any field
  const best = use.find((deal) => deal.amount) ?? use[0];

  const investors = new Map();
  for (const deal of use) for (const { name, role, sentence } of deal.investors) {
    const key = nameKey(name), before = investors.get(key);
    if (before) {
      before.sources.add(deal.source);
      if (role === 'Lead' && before.role !== 'Lead' && deal.kind !== 'copy') before.role = 'Lead';
    } else investors.set(key, { name, role, sentence, url: deal.url, sources: new Set([deal.source]), links: deal.links ?? [] });
  }
  const earlier = new Map();
  for (const deal of older) for (const { name, sentence } of deal.investors) if (!investors.has(nameKey(name))) earlier.set(nameKey(name), { name, role: 'Earlier round', sentence, url: deal.url, sources: new Set([deal.source]), links: [] });

  const press = use.find((deal) => deal.kind === 'company') ?? use.find((deal) => deal.kind === 'sheet') ?? use.find((deal) => deal.kind === 'news') ?? use[0];
  const second = use.find((deal) => deal !== press && deal.source !== press?.source);
  const website = site?.website || first(use.map((deal) => deal.website));
  const about = first(use.map((deal) => deal.about));
  const description = about || site?.description || '';
  const announced = best?.amount ?? null;
  const row = {
    ID: website ? new URL(website).hostname.replace(/^www\./, '') : '',
    press_release_url: press?.url ?? '',
    startup_name: use[0]?.company ?? niceName(filing?.name ?? group[0].company),
    startup_website: website,
    funding_round: first(use.map((deal) => deal.round)),
    funding_amount: announced && status !== 'Review' ? writeAmount(announced) : filing?.sold ? shortAmount(filing.sold) : announced ? writeAmount(announced) : '',
    investors: [...investors.values()].map((i) => i.name).join(', '),
    sector: sectors(`${description} ${site?.description ?? ''}`),
    headquarters: filing ? headquarters(filing) : first(use.map((deal) => deal.place)),
    announcement_date: press ? press.date : '',
    startup_description: description,
    startup_linkedin_url: site?.linkedin ?? '',
    founded_year: site?.founded || Number(about.match(/\b(?:founded|established) in ((?:19|20)\d\d)\b/i)?.[1]) || '',
    careers_url: site?.careers ?? '',
    status,
    lead_investor: [...investors.values()].filter((i) => i.role === 'Lead').map((i) => i.name).join(', '),
    other_known_backers: [...earlier.values()].map((i) => i.name).join(', '),
    amount_announced: announced ? writeAmount(announced) : '',
    amount_filed_usd: filing?.sold ?? '',
    source_count: Math.max(1, (filing ? 1 : 0) + new Set(use.filter((deal) => deal.kind !== 'copy' && (deal.kind !== 'sheet' || use.every((d) => d.kind === 'sheet'))).map((deal) => deal.source)).size), // sites that copy announcements prove nothing extra
    sources: [filing ? 'SEC filing' : '', ...new Set(use.map((deal) => (deal.kind === 'copy' ? `${deal.source} (copy)` : deal.source)))].filter(Boolean).join(', '),
    second_source_url: second?.url ?? '',
    check: statusNote,
  };

  if (filing) {
    const url = publicUrl(filingPath(entry));
    note('legal_name', filing.name, 'primaryIssuer > entityName', url);
    note('amount_filed_usd', filing.sold ?? filing.soldAsFiled, 'offeringSalesAmounts > totalAmountSold', url);
    note('amount_offered_usd', filing.offeredAsFiled, 'offeringSalesAmounts > totalOfferingAmount', url);
    note('amount note', filing.amountNote, 'offeringSalesAmounts > clarificationOfResponse', url);
    note('headquarters', row.headquarters, `issuerAddress: ${filing.city}, ${filing.regionName}`, url);
    note('first_sale_date', filing.firstSale, 'typeOfFiling > dateOfFirstSale', url);
    note('industry_as_filed', filing.industry, 'industryGroup > industryGroupType', url);
  }
  for (const deal of use) for (const { column, value, sentence } of deal.evidence) if (column !== 'headquarters' || !filing) note(column, value, sentence, deal.url);
  if (press) note('announcement_date', press.date, `Date shown by ${press.source}${press.kind === 'copy' ? ', which can be a few days after the real announcement' : ''}`, press.url);
  if (website) note('startup_website', website, site?.websiteProof || 'Linked in the announcement', site?.website ? website : press?.url);
  if (description) note('startup_description', description, about ? '"About" text in the announcement' : 'Description on the company\'s website', about ? use.find((deal) => deal.about)?.url : website);
  if (site?.linkedin) note('startup_linkedin_url', site.linkedin, ...site.proof.linkedin);
  if (site?.careers) note('careers_url', site.careers, ...site.proof.careers);
  if (site?.founded) note('founded_year', site.founded, ...site.proof.founded);
  if (row.sector) note('sector', row.sector, 'Chosen from words in the description', website || press?.url);
  for (const i of earlier.values()) note('other_known_backers', i.name, i.sentence, i.url);

  return { entry, row, status, evidence, inSheet: use.find((deal) => deal.inSheet)?.inSheet ?? '', texts: use.map((deal) => deal.text ?? ''), investors: [...investors.values()], earlier: [...earlier.values()], tried: site?.tried ?? [], filing_url: filing ? publicUrl(folderPath(entry)) : '' };
}

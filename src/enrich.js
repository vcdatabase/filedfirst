// Runs every lookup for the raises in this period: announcements, company websites, then investors.
import { boardLinks } from './boards.js';
import { check, combine, groupNews, matches } from './combine.js';
import { sentences } from './extract.js';
import { readJobs } from './hiring.js';
import { historyPath, isHistory, readHistory } from './history.js';
import { readPlans } from './intel/signals.js';
import { nameKey } from './names.js';
import { collectNews } from './news.js';
import { readCompany } from './site.js';
import { namesStartup, readInvestor } from './investors.js';
import { findAmounts } from './values.js';
import { pool } from './web.js';

const back = (date, days) => new Date(Date.parse(date) - days * 86_400_000).toISOString().slice(0, 10);
const people = (filing) => filing.people.map((person) => person.replace(/\s*\(.*\)$/, '')).filter((name) => name.includes(' '));

/** Raises you already have, in the same form as an announcement, so a new filing or article can be matched to them. */
export const fromSheet = (raises, since) => raises.filter((r) => r.press && r.date >= since).map((r) => ({
  company: r.name, amount: findAmounts(r.amount ?? '')[0] ?? null, round: r.round ?? '', date: r.date, place: r.hq ?? '', website: r.website ?? '', about: r.about ?? '', links: [], evidence: [], text: '',
  investors: (r.investors ?? []).map((name) => ({ name, role: r.lead?.includes(name) ? 'Lead' : 'Participant', sentence: 'Listed in your main sheet' })), source: 'Your main sheet', kind: 'sheet', url: r.press, inSheet: r.id,
}));

/**
 * judged: this period's filings. earlier: filings saved by earlier runs, so a late announcement still finds its filing.
 * start: first day of the period. newsBack: how many days before it announcements are read. A filing often follows its
 * announcement by weeks: your own raises cover those weeks, here or later in the panel.
 */
export async function enrich({ judged, earlier = [], web, mine, raises = [], partners = null, newsBack = raises.length ? 3 : 45, sec = null, start, today, log = console.log }) {
  log('\nReading announcements...');
  const news = await collectNews(web, { from: back(start, newsBack), today, known: mine.known, log });
  const groups = groupNews([...news.deals, ...fromSheet(raises, back(start, 120))]);

  const usable = (entry) => entry.answer !== 'NO';
  const inPeriod = judged.filter(usable), before = earlier.filter(usable);
  const jobs = new Map(inPeriod.map((entry) => [entry.id, { entry, group: [], match: null }]));
  const taken = new Set();
  for (const pick of [inPeriod, before]) for (const group of groups) {
    if (taken.has(group)) continue;
    if (pick === before && group[0].date < start) continue;
    const options = pick.map((entry) => ({ entry, group, match: matches(entry.filing, entry.filed, group) })).filter((option) => option.match && !jobs.get(option.entry.id)?.group.length)
      .sort((a, b) => Number(b.match.sure) - Number(a.match.sure) || b.match.proofs.length - a.match.proofs.length);
    if (!options.length) continue;
    jobs.set(options[0].entry.id, options[0]);
    if (options[0].match.sure) taken.add(group); // an unproven match still lets the announcement stand on its own
  }
  const work = [...jobs.values()];
  for (const group of groups) if (!taken.has(group) && group[0].date >= start && group.some((deal) => deal.kind !== 'sheet')) work.push({ entry: null, group, match: null });

  log(`\nLooking up ${work.length} companies...`);
  let done = 0;
  const deals = await pool(work, 6, async (job) => {
    let site = null;
    const { entry, group, match } = job;
    if (!entry || match || entry.answer === 'YES' || entry.filing.sold >= 100_000) {
      const trusted = !entry || match?.sure;
      const who = entry
        ? { name: entry.filing.name, people: people(entry.filing), city: entry.filing.city, region: entry.filing.regionName, regionCode: entry.filing.region }
        : { name: group[0].company, people: [], city: group[0].place.split(', ')[0], region: group[0].place.split(', ')[1] ?? '' };
      try {
        site = await readCompany(web, who, trusted ? group.map((deal) => deal.website).find(Boolean) : '');
      } catch (error) {
        site = { website: '', tried: [error.message], news: [], proof: {} };
      }
    }
    if (++done % 10 === 0 || done === work.length) log(`  ${done} of ${work.length}`);
    const deal = combine({ entry, group, match, site });
    // A doubt about the type of company is settled when an announcement confirms the raise.
    deal.tab = deal.status === 'Review' || (entry?.answer === 'REVIEW' && deal.status !== 'Confirmed') ? 'Review' : 'Funding';
    deal.reason = [entry?.answer === 'REVIEW' ? entry.reason : '', deal.row.check].filter(Boolean).join('. ');
    deal.board = entry && partners ? boardLinks(entry.filing.people, partners) : [];
    deal.plans = readPlans(deal.texts.flatMap(sentences));
    if (site?.jobBoard) {
      try { deal.jobs = await readJobs(web, site.jobBoard, today); } catch { /* the job board cannot be read */ }
    }
    if (entry && sec) {
      try {
        deal.history = readHistory(await sec(historyPath(entry.cik), isHistory), entry);
        if (deal.history.tickers.length) Object.assign(deal, { tab: 'Review', reason: `The SEC lists a stock ticker for it (${deal.history.tickers.join(', ')}), so it may be a listed company` });
      } catch { /* no history could be read */ }
    }
    return deal;
  });

  const names = new Map();
  for (const deal of deals) for (const investor of [...deal.investors, ...deal.earlier]) {
    const key = nameKey(investor.name), found = names.get(key) ?? { name: investor.name, links: [], deals: [] };
    found.links.push(...investor.links);
    found.deals.push({ deal, investor });
    names.set(key, found);
  }
  log(`\nLooking up ${names.size} investors...`);
  let read = 0;
  const investors = await pool([...names.values()], 6, async ({ name, links, deals: theirs }) => {
    const investor = await readInvestor(web, name, { mine, links });
    for (const { deal, investor: role } of theirs) role.confirmedAt = investor.website ? await namesStartup(web, investor.website, deal.row.startup_name) : '';
    if (++read % 25 === 0 || read === names.size) log(`  ${read} of ${names.size}`);
    return { ...investor, deals: theirs };
  });
  for (const investor of investors) for (const { investor: role } of investor.deals) role.details = investor;
  return { deals, investors, news };
}
export { check };

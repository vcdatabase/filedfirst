// Turns the results into the spreadsheet.
import { headquarters, shortAmount } from './judge.js';
import { folderPath } from './paths.js';
import { publicUrl } from './sec.js';
import { workbook } from './xlsx.js';

const col = (title, width) => ({ title, width });
// The first 14 columns match the owner's main sheet, in the same order.
export const MAIN = [
  col('ID', 22), col('press_release_url', 40), col('startup_name', 28), col('startup_website', 30), col('funding_round', 14), col('funding_amount', 15),
  col('investors', 55), col('sector', 34), col('headquarters', 38), col('announcement_date', 18), col('startup_description', 60), col('startup_linkedin_url', 40),
  col('founded_year', 13), col('careers_url', 34),
];
const EXTRA = [
  col('status', 12), col('lead_investor', 28), col('other_known_backers', 40), col('amount_announced', 18), col('amount_filed_usd', 17), col('source_count', 13),
  col('sources', 34), col('second_source_url', 40), col('filing_url', 50), col('filing_date', 12), col('first_sale_date', 15), col('investor_count_filed', 19),
  col('security_type', 28), col('legal_name', 30), col('incorporated_year', 17), col('people', 50), col('board_investors', 40), col('open_jobs', 11), col('jobs_url', 40), col('earlier_sec_raises', 18), col('former_names', 30), col('plans', 60), col('in_your_sheet', 13), col('check', 80),
];
const FUNDING = [...MAIN, ...EXTRA];
const REVIEW = [col('your_answer', 13), col('reason', 80), ...FUNDING.slice(0, -1)];

const values = (deal) => {
  const f = deal.entry?.filing, row = deal.row;
  const filed = f ? {
    filing_url: deal.filing_url, filing_date: deal.entry.filed, first_sale_date: f.firstSale, investor_count_filed: f.investorCount === '' ? '' : Number(f.investorCount),
    security_type: [...f.securities, f.otherSecurity].filter(Boolean).join(', '), legal_name: f.name, incorporated_year: f.incorporated, people: f.people.join('; '),
  } : {};
  const extra = {
    board_investors: [...new Set((deal.board ?? []).map((link) => link.firm + (link.sure ? '' : ' (not sure)')))].join(', '), open_jobs: deal.jobs?.open, jobs_url: deal.jobs?.url,
    earlier_sec_raises: deal.history?.earlier.length, former_names: deal.history?.formerNames.join(', '), plans: (deal.plans ?? []).map(({ plan, text }) => `${plan}: ${text}`).join(' | '), in_your_sheet: deal.inSheet ? 'Yes' : '',
  };
  return FUNDING.map(({ title }) => row[title] ?? filed[title] ?? extra[title] ?? '');
};

/** A filing on its own, used with --sec-only. */
const plainDeal = (entry) => ({
  entry, status: 'Filed', evidence: [], investors: [], earlier: [], tried: [], tab: entry.answer === 'YES' ? 'Funding' : 'Review', reason: entry.reason, filing_url: publicUrl(folderPath(entry)),
  row: { startup_name: entry.filing.name, funding_amount: entry.filing.sold === null ? '' : shortAmount(entry.filing.sold), headquarters: headquarters(entry.filing), status: 'Filed', amount_filed_usd: entry.filing.sold, source_count: 1, sources: 'SEC filing', check: entry.reason },
});

const WHY = {
  startup_website: (deal) => (deal.tried.length ? `Looked at: ${deal.tried.join('; ')}` : 'No website with this name could be proved to be theirs'),
  funding_round: (deal) => deal.roundWhy ?? 'The filing does not give the round, and no announcement names it',
  investors: (deal) => (deal.row.press_release_url ? 'The announcement names no investors' : 'The filing gives only the number of investors, and no announcement was found'),
  announcement_date: () => 'No announcement was found',
  startup_description: () => 'Nothing on a proved website or announcement',
  startup_linkedin_url: () => 'No company LinkedIn link on a proved website',
  founded_year: () => 'Not stated on the pages read. The year of incorporation is not used, because it is often different',
  careers_url: () => 'No careers link on a proved website',
};

const filingRow = (entry) => [entry.answer, entry.reason, entry.filing.name, entry.filing.sold ?? entry.filing.soldAsFiled, entry.filing.industry, entry.filed, publicUrl(folderPath(entry))];

/** result: from enrich(), or null with --sec-only. */
export function buildReport({ judged, result = null, failed = [], notes = [], filings = judged.map(filingRow) }) {
  const deals = result?.deals ?? judged.filter((entry) => entry.answer !== 'NO').map(plainDeal);
  const sold = (deal) => deal.row.amount_filed_usd || 0;
  const order = { Confirmed: 0, Announced: 1, Filed: 2, Review: 3 };
  const pick = (tab) => deals.filter((deal) => deal.tab === tab).sort((a, b) => order[a.status] - order[b.status] || sold(b) - sold(a));
  const funding = pick('Funding'), review = pick('Review');
  const name = (deal) => deal.row.startup_name;

  const together = [...funding, ...review].flatMap((deal) => [...deal.investors, ...deal.earlier].map((i) => [
    name(deal), deal.row.funding_round, deal.row.funding_amount, deal.row.announcement_date, deal.status, i.name, i.role, i.details?.website, i.details?.linkedin, i.details?.match,
    [...i.sources].join(', '), i.confirmedAt || '', i.sentence, i.url,
  ]));
  const sheets = [
    { name: 'Funding', columns: FUNDING, rows: funding.map(values) },
    {
      name: 'Funding + investors',
      columns: [col('startup_name', 28), col('funding_round', 14), col('funding_amount', 15), col('announcement_date', 18), col('status', 12), col('investor', 32), col('role', 24), col('investor_website', 34), col('investor_linkedin', 44), col('your_list', 34), col('named_by', 26), col('investor_site_names_startup', 40), col('what the source says', 90), col('source', 50)],
      rows: together,
    },
    {
      name: 'Investors',
      columns: [col('investor', 34), col('type', 22), col('website', 36), col('linkedin', 46), col('your_list', 36), col('deals_here', 11), col('startups', 50), col('about', 70), col('how the website was found', 44)],
      rows: (result?.investors ?? []).map((i) => [i.name, i.type, i.website, i.linkedin, i.match, i.deals.length, [...new Set(i.deals.map(({ deal, investor }) => name(deal) + (investor.role === 'Earlier round' ? ' (earlier round)' : '')))].join(', '), i.about, i.proof])
        .sort((a, b) => b[5] - a[5] || a[0].localeCompare(b[0])),
    },
    { name: 'Review', columns: REVIEW, rows: review.map((deal) => ['', deal.reason, ...values(deal).slice(0, -1)]) },
    {
      name: 'Still blank', columns: [col('startup_name', 30), col('column', 22), col('why', 110)],
      rows: result ? funding.flatMap((deal) => Object.entries(WHY).filter(([column]) => !deal.row[column]).map(([column, why]) => [name(deal), column, why(deal)])) : [],
    },
    {
      name: 'Evidence', columns: [col('startup_name', 30), col('column', 22), col('value', 44), col('what the source says', 90), col('source', 60)],
      rows: [...funding, ...review].flatMap((deal) => deal.evidence.map((e) => [name(deal), e.column, e.value, e.text, e.url])),
    },
    {
      name: 'All filings', columns: [col('answer', 10), col('reason', 60), col('company', 40), col('amount_raised_usd', 19), col('industry_as_filed', 24), col('filing_date', 12), col('filing_url', 60)],
      rows: filings,
    },
    {
      name: 'Left out news', columns: [col('source', 18), col('headline', 90), col('reason', 50), col('url', 60)],
      rows: (result?.news.skipped ?? []).map((item) => [item.source, item.title, item.reason, item.url]),
    },
    {
      name: 'Failed', columns: [col('company', 40), col('filing_date', 12), col('tries', 8), col('last problem', 70), col('filing_url', 60)],
      rows: failed.map((entry) => [entry.name, entry.filed, entry.tries, entry.problem, publicUrl(folderPath(entry))]),
    },
    { name: 'Run', columns: [col('item', 34), col('value', 100)], rows: notes },
  ];
  const status = (which) => deals.filter((deal) => deal.tab === 'Funding' && deal.status === which).length;
  return { file: workbook(sheets), deals, count: { confirmed: status('Confirmed'), announced: status('Announced'), filed: status('Filed'), review: review.length, no: judged.filter((entry) => entry.answer === 'NO').length, investors: result?.investors.length ?? 0 } };
}

// Moves what the scraper found into the private database, without losing any decision the owner made.
import { boardLinks, indexPeople } from '../boards.js';
import { findInMyList, makeList } from '../mylist.js';
import { nameKey } from '../names.js';
import { companyKey, cleanRound, daysBetween } from './clean.js';
import { findAmounts } from '../values.js';
import { niceDate } from './signals.js';

const split = (text) => String(text ?? '').split(',').map((part) => part.trim()).filter(Boolean);

/** One finished lookup, in the form the database keeps. */
export function pack(deal) {
  const f = deal.entry?.filing, { row } = deal;
  return {
    name: row.startup_name, website: row.startup_website, round: row.funding_round, amount: row.funding_amount, investors: deal.investors.map((i) => i.name), lead: split(row.lead_investor), sector: row.sector, hq: row.headquarters,
    date: row.announcement_date || deal.entry?.filed || '', about: row.startup_description, linkedin: row.startup_linkedin_url, founded: String(row.founded_year || ''), careers: row.careers_url, press: row.press_release_url,
    status: deal.status, tab: deal.tab, why: deal.reason, sources: row.sources, sourceCount: row.source_count, second: row.second_source_url, inSheet: deal.inSheet,
    earlierBackers: deal.earlier.map((i) => i.name), evidence: deal.evidence.map(({ column, value, text, url }) => ({ column, value, text: String(text ?? '').slice(0, 500), url })),
    backersFound: [...deal.investors, ...deal.earlier].map((i) => ({ name: i.name, role: i.role, website: i.details?.website ?? '', linkedin: i.details?.linkedin ?? '', match: i.details?.match ?? '', type: i.details?.type ?? '', sentence: i.sentence, url: i.url, confirmedAt: i.confirmedAt || '' })),
    filing: f ? { id: deal.entry.id, url: deal.filing_url, filed: deal.entry.filed, firstSale: f.firstSale, sold: f.sold, offered: f.offered, investorCount: f.investorCount, securities: [...f.securities, f.otherSecurity].filter(Boolean).join(', '), legalName: f.name, incorporated: f.incorporated } : null,
    people: f?.people ?? [], // only to find board seats; takeIn removes it again
    board: deal.board ?? [], plans: deal.plans ?? [], jobs: deal.jobs ?? null, history: deal.history ? { earlier: deal.history.earlier, formerNames: deal.history.formerNames, complete: deal.history.complete } : null,
  };
}

const NEAR = 60;
const amountOf = (raise) => findAmounts(raise.amount ?? '')[0] ?? null;
const agree = (a, b) => {
  const [x, y] = [amountOf(a), amountOf(b)];
  return !x || !y || x.currency !== y.currency || Math.abs(x.value - y.value) <= 0.1 * Math.max(x.value, y.value);
};
const sameRound = (a, b) => !a.round || !b.round || cleanRound(a.round) === cleanRound(b.round);

/** Is this the same raise as one already kept? A company's next round must stay separate. */
export function sameRaise(a, b) {
  if (a.filing?.id && a.filing.id === b.filing?.id) return true;
  if (a.press && a.press === b.press) return true;
  const same = a.website && b.website ? companyKey(a) === companyKey(b) : nameKey(a.name) === nameKey(b.name);
  return same && Boolean(a.date && b.date) && Math.abs(daysBetween(a.date, b.date)) <= NEAR && agree(a, b) && sameRound(a, b);
}

const FILL = ['website', 'round', 'amount', 'sector', 'hq', 'about', 'linkedin', 'founded', 'careers', 'press'];
const RENEW = ['filing', 'board', 'plans', 'jobs', 'history', 'evidence', 'backersFound', 'earlierBackers', 'sources', 'sourceCount', 'second', 'why'];
const has = (value) => (Array.isArray(value) ? value.length > 0 : Boolean(value));

/** The run on GitHub has none of your private lists. So your own investors and partners are recognised here. */
function addPrivate(found, { mine, partners }) {
  for (const backer of found.backersFound ?? []) {
    if (backer.match || !mine().size) continue;
    const { firm, match } = findInMyList(backer.name, mine());
    Object.assign(backer, { match, website: firm?.website || backer.website, linkedin: firm?.linkedin || backer.linkedin });
  }
  if (!has(found.board) && has(found.people) && partners().size) found.board = boardLinks(found.people, partners());
  delete found.people;
}
/** A later run finds the same names again. What you answered about them stays. */
function keepAnswers(old, found) {
  for (const seat of found.board ?? []) seat.confirmed ??= old.board?.find((s) => s.person === seat.person && s.firm === seat.firm)?.confirmed;
  const answered = (old.board ?? []).filter((s) => s.confirmed !== undefined && !found.board?.some((n) => n.person === s.person && n.firm === s.firm));
  if (has(found.board)) found.board.push(...answered);
  for (const backer of found.backersFound ?? []) backer.checked ??= old.backersFound?.find((b) => nameKey(b.name) === nameKey(backer.name))?.checked;
}
/** The announcement and the filing are both here, and their amounts agree. */
function bothAgree(raise) {
  const stated = amountOf(raise), filed = raise.filing?.sold;
  return Boolean(raise.press && filed && stated?.currency === '$') && Math.abs(stated.value - filed) <= 0.1 * Math.max(stated.value, filed);
}

/** result: { runAt, raises, sources, problems, counts, rates }. Returns what changed. */
export function takeIn(db, result, now = new Date().toISOString()) {
  const change = { added: 0, updated: 0, matched: 0 }, once = (make) => { let made; return () => (made ??= make()); };
  const lists = { mine: once(() => makeList(db.firms, db.names)), partners: once(() => indexPeople(db.people ?? [])) };
  // Raises are looked up by filing, announcement, website and name, so only a handful are compared each time.
  const byKey = new Map(), keys = (r) => [r.filing?.id, r.press, r.website && companyKey(r), nameKey(r.name)].filter(Boolean);
  const remember = (raise) => { for (const key of keys(raise)) byKey.set(key, [...(byKey.get(key) ?? []), raise]); };
  db.raises.forEach(remember);
  const byId = new Map(db.raises.map((raise) => [raise.id, raise]));
  for (const { tab, inSheet, ...found } of result.raises) {
    addPrivate(found, lists);
    const old = byId.get(inSheet) ?? keys(found).flatMap((key) => byKey.get(key) ?? []).find((raise) => sameRaise(raise, found));
    if (!old) {
      // The same company raised recently: this may be more of that round, so a person decides.
      const before = keys(found).slice(-2).flatMap((key) => byKey.get(key) ?? []).filter((r) => r.date && found.date && Math.abs(daysBetween(r.date, found.date)) <= 200).sort((a, b) => b.date.localeCompare(a.date))[0];
      const doubt = before ? `You already have ${before.name}: ${[before.round, before.amount].filter(Boolean).join(', ') || 'a raise'} on ${niceDate(before.date)}. Is this new money, or part of that round?` : '';
      const raise = { id: db.newId('r'), ...found, ...(doubt && { doubt }), why: [doubt, found.why].filter(Boolean).join(' '), needs: tab === 'Review' || doubt ? 'decision' : 'approval', decision: '', added: now };
      db.raises.push(raise);
      byId.set(raise.id, raise);
      remember(raise);
      change.added++;
      continue;
    }
    // Your own values are never overwritten. Blanks are filled, and the proof around them is refreshed.
    for (const field of FILL) if (!has(old[field]) && has(found[field])) old[field] = found[field];
    if (!has(old.investors) && has(found.investors)) Object.assign(old, { investors: found.investors, lead: found.lead });
    keepAnswers(old, found);
    for (const field of RENEW) if (has(found[field])) old[field] = found[field];
    if (old.doubt) old.why = [old.doubt, found.why].filter(Boolean).join(' ');
    if (old.origin === 'sheet') {
      change.matched++;
      if ((found.filing && found.status === 'Confirmed') || bothAgree(old)) old.status = 'Confirmed';
    } else {
      change.updated++;
      // Once confirmed, it stays confirmed when a source is offline today.
      const status = old.status === 'Confirmed' || bothAgree(old) ? 'Confirmed' : found.status;
      if (!old.decision) Object.assign(old, { status, needs: tab === 'Review' || old.doubt ? 'decision' : 'approval' });
    }
    old.seen = now;
  }
  db.runs.push({ at: result.runAt, from: result.from, to: result.to, missed: result.missed ?? [], counts: result.counts, sources: result.sources, problems: result.problems, ...change });
  db.runs.splice(0, Math.max(0, db.runs.length - 120));
  if (result.rates && !(db.settings.rates ?? []).some((day) => day.date === result.rates.date)) db.settings.rates = [...(db.settings.rates ?? []), result.rates];
  return change;
}

/** Your main sheet's columns -> the database's names, and back in the same order for pasting. */
export const SHEET = [
  ['ID', (r) => (r.website ? companyKey(r) : '')], ['press_release_url', (r) => r.press || r.filing?.url], ['startup_name', (r) => r.name], ['startup_website', (r) => r.website], ['funding_round', (r) => r.round], ['funding_amount', (r) => r.amount],
  ['investors', (r) => (r.investors ?? []).join(', ')], ['sector', (r) => r.sector], ['headquarters', (r) => r.hq], ['announcement_date', (r) => r.date], ['startup_description', (r) => r.about], ['startup_linkedin_url', (r) => r.linkedin], ['founded_year', (r) => r.founded], ['careers_url', (r) => r.careers],
];
export const toSheetRow = (raise) => SHEET.map(([, read]) => String(read(raise) ?? ''));
export const fromSheetRow = (row, id) => ({
  id, origin: 'sheet', name: row.startup_name, website: row.startup_website, round: row.funding_round, amount: row.funding_amount, investors: split(row.investors), sector: row.sector, hq: row.headquarters, date: row.announcement_date,
  about: row.startup_description, linkedin: row.startup_linkedin_url, founded: row.founded_year, careers: row.careers_url, press: row.press_release_url, status: 'Announced', decision: 'yes',
});

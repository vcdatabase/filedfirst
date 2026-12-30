// Why contact this company now? Every point in the score comes with the fact behind it.
// The weights are a judgement, not a law. Change them here; the brief and the panel follow.
import { daysBetween, median, shortUsd } from './clean.js';
import { isQuote } from '../extract.js';

export const MAX = { recent: 35, size: 20, early: 15, hiring: 15, backers: 10, proof: 5 };

const step = (value, steps) => steps.find(([from]) => value >= from)?.[1] ?? 0;
const count = (n, word) => `${n.toLocaleString('en-US')} ${word}${n === 1 ? '' : 's'}`;
/** "Dec 25, Dec 26 and Dec 30" */
export const dayNames = (days) => { const names = days.map((d) => niceDate(d).replace(/, \d{4}$/, '')); return names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`; };
export const niceDate = (date) => new Date(`${date}T00:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });

/** What is normal in this database: the middle round size per stage, and how often each investor invested. */
export function normal(raises) {
  const sizes = {}, deals = new Map();
  for (const raise of raises) {
    if (raise.usd) (sizes[raise.stage] ??= []).push(raise.usd);
    for (const { id } of raise.backers) deals.set(id, (deals.get(id) ?? 0) + 1);
  }
  return { typical: Object.fromEntries(Object.entries(sizes).filter(([, list]) => list.length >= 20).map(([stage, list]) => [stage, median(list)])), deals };
}

/** raise: from prepare(). usual: from normal(). earlier: this company's other raises. */
export function signals(raise, { today, usual, earlier = [] }) {
  const found = [];
  const add = (kind, points, text) => points > 0 && found.push({ kind, points, text });

  const age = Math.max(0, daysBetween(raise.date, today));
  const when = raise.status === 'Filed' ? 'Reported raising money' : 'Announced';
  add('recent', step(-age, [[-3, 35], [-7, 30], [-14, 22], [-30, 12], [-60, 5]]), age === 0 ? `${when} today` : `${when} ${count(age, 'day')} ago, on ${niceDate(raise.date)}`);

  if (raise.usd) {
    const typical = !/^(?:Pre-Seed|Seed|Series)/.test(raise.stage) ? 0 : usual.typical[raise.stage], times = typical ? raise.usd / typical : 0;
    const compared = times >= 1.5 ? `. That is ${times >= 10 ? Math.round(times) : Math.round(times * 10) / 10} times a typical ${raise.stage} round (${shortUsd(typical)})` : '';
    add('size', step(raise.usd, [[50e6, 20], [20e6, 17], [10e6, 14], [5e6, 11], [2e6, 8], [5e5, 4], [1, 2]]), `Raised ${raise.amount && !raise.amount.startsWith('$') ? `${raise.amount}, about ${shortUsd(raise.usd)}` : raise.amount || shortUsd(raise.usd)}${compared}`);
  }

  if (raise.status === 'Filed') add('early', 15, 'Found in its SEC filing. No announcement found yet');

  if (raise.jobs?.open) {
    const { open, newLast30Days: fresh, teams = [] } = raise.jobs;
    const where = teams.filter(([team]) => team !== 'Other').slice(0, 3).map(([team, n]) => `${n} in ${team.toLowerCase()}`).join(', ');
    add('hiring', open >= 10 || fresh >= 5 ? 15 : open >= 3 ? 10 : 6, `Hiring now: ${count(open, 'open job')}${where ? ` (${where})` : ''}${fresh ? `, ${fresh} posted in the last 30 days` : ''}`);
  }

  const known = raise.backers.map((b) => ({ ...b, deals: usual.deals.get(b.id) ?? 0 })).sort((a, b) => b.deals - a.deals);
  if (known[0]?.deals >= 5) add('backers', known[0].deals >= 20 ? 10 : 6, `Backed by ${known[0].name}, which is in ${count(known[0].deals, 'raise')} in our records`);
  else if (known.length) add('backers', 3, `Backed by ${known.slice(0, 2).map((b) => b.name).join(' and ')}`);
  else if (raise.board?.some((link) => link.confirmed)) {
    const firms = [...new Set(raise.board.filter((link) => link.confirmed).map((link) => link.firm))]; // only seats the owner has confirmed
    add('backers', 6, `${firms.slice(0, 2).join(' and ')} ${firms.length === 1 ? 'has' : 'have'} a seat on the board`);
  }

  if (raise.status === 'Confirmed') add('proof', 5, 'The SEC filing and the announcement agree');
  else if (raise.status !== 'Review') add('proof', 3, raise.status === 'Filed' ? 'Taken from an official SEC filing' : 'Taken from the announcement');

  const notes = [];
  const before = earlier.filter((r) => r.date < raise.date).sort((a, b) => b.date.localeCompare(a.date))[0];
  if (before) notes.push(`Also raised ${before.amount || 'an undisclosed amount'} on ${niceDate(before.date)}`);
  if (raise.history?.earlier?.length) notes.push(`${count(raise.history.earlier.length, 'earlier raise')} on file with the SEC, the last on ${niceDate(raise.history.earlier[0].date)}`);
  else if (raise.history && raise.history.complete) notes.push('First raise on file with the SEC');
  for (const { plan, text } of raise.plans ?? []) notes.push(`Plans (${plan.toLowerCase()}): ${text}`);
  return { score: found.reduce((sum, s) => sum + s.points, 0), reasons: found.sort((a, b) => b.points - a.points), notes };
}

// ---------- What the company says it will do with the money ----------
const PLAN = [
  ['Hiring', /\b(?:hir(?:e|ing)|grow(?:ing)? (?:its|the|our) [\w\s-]{0,24}teams?|expand(?:ing)? (?:its|the|our) [\w\s-]{0,24}teams?|headcount|recruit\w*|new talent|add(?:ing)? (?:engineers|staff|employees))\b/i],
  ['New markets', /\b(?:(?:geographic|international|global|market|us|u\.s\.|european|regional) expansion|expand(?:ing)? (?:into|across|internationally|globally|in)|enter(?:ing)? new markets|new (?:markets|geographies|cities|countries|regions))\b/i],
  ['Sales and marketing', /\b(?:go-to-market|sales and marketing|commerciali[sz]\w+|customer acquisition|scale (?:sales|commercial)|marketing efforts|distribution)\b/i],
  ['Product', /\b(?:product development|develop(?:ing)? (?:its|the|new|our)|r&d|research and development|platform development|product roadmap|new products?|enhance (?:its|the) (?:platform|product|technology))\b/i],
  ['Production', /\b(?:manufactur\w+|production capacity|factory|facility|scale production)\b/i],
  ['Clinical work', /\b(?:clinical (?:trials?|development|stud(?:y|ies))|phase [123i]+|fda|ind-enabling)\b/i],
  ['Acquisitions', /\b(?:acquisitions|acquire (?:companies|businesses))\b/i],
];
const USE = /\b(?:will (?:be )?use[ds]?|plans? to use|intends? to use|use of (?:funds|proceeds)|earmarked|(?:funding|funds|capital|investment|proceeds|financing|money|round|raise)\s+(?:will|to be|is set to|is intended to|enables?|allows?|supports?)|with the (?:new )?(?:funding|capital|investment|funds))\b/i;

/** sentences: from the announcement. Quotations are left out because they are opinion, not plan. */
export function readPlans(sentences) {
  const plans = new Map();
  for (const sentence of sentences) {
    if (isQuote(sentence) || !USE.test(sentence) || sentence.length > 420) continue;
    for (const [plan, rule] of PLAN) if (!plans.has(plan) && rule.test(sentence)) plans.set(plan, { plan, text: sentence });
  }
  return [...plans.values()].slice(0, 4);
}

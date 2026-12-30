// Writes first drafts from real raises in the person's market. The owner reads, changes and sends every message himself.
// They follow his own rules: "Hi Name —", one point, under 300 characters, and a short question at the end.
import { fits, investorBrief, marketName } from '../intel/brief.js';
import { addDays, shortUsd } from '../intel/clean.js';

const join = (names) => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`);
const amount = (raise) => raise.amount || shortUsd(raise.usd);
export const KINDS = ['founder', 'recruiter', 'agency', 'software', 'investor', 'other'];
const WHY = { recruiter: 'Do you recruit for companies like these', agency: 'Do you work with companies this early', software: 'Do you sell to companies like these', investor: 'Would it help to see raises like these each week', other: 'Would it help to see these each week' };
export const LIMIT = 300;

/** Drops names from the end until the text fits. */
function shorten(build, items) {
  for (let n = items.length; n > 0; n--) if (build(items.slice(0, n)).length <= LIMIT) return build(items.slice(0, n));
  return build(items.slice(0, 1));
}

/** price: the owner's own words, for example "$149 a month". */
export function drafts(lead, engine, today, { price = '' } = {}) {
  const first = String(lead.name ?? '').trim().split(' ')[0] || 'there', hi = `Hi ${first} — `, market = marketName(lead), short = market.replace(/^All sectors/, 'startup').replace(' in the United States', '');
  const [sector, where = ''] = short.split(/ in (?=[A-Z])/), startups = `${sector === 'startup' ? '' : `${sector} `}startups${where && ` in ${where}`}`;
  const ask = { when: 'After they read it', body: `${hi}was it useful? If something was wrong or missing, tell me and I'll fix it. If it helped, I can send it for your market every ${lead.kind === 'founder' ? 'month' : 'Monday'}${price ? `, ${price}` : ''}. Want me to?` };

  if (lead.kind === 'founder') {
    const data = investorBrief(engine, lead, { to: today }), fresh = data.picks.filter((i) => i.website).slice(0, 3);
    if (!fresh.length) return { note: `No investor activity found for ${data.market}. Choose a wider market.`, messages: [] };
    const show = (i) => `${i.name} (${i.deals[0].name})`, just = fresh.every((i) => i.deals[0].date > addDays(today, -30)) ? 'just' : 'recently';
    return {
      note: '', proof: fresh.map((i) => ({ name: `${i.name}: ${i.deals[0].name}`, url: i.deals[0].press || i.deals[0].filing?.url })),
      messages: [
        { when: 'First message', body: shorten((some) => `${hi}${some.length === 1 ? 'one firm' : `${some.length === 2 ? 'two' : 'three'} firms`} that ${just} backed ${startups}: ${join(some.map(show))}. I have ${data.count} investors active in your market in the last 6 months, with proof. Raising soon? I can send you the set, free.`, fresh) },
        { when: 'Once, after 4 days', body: `${hi}just bumping this in case it got buried. Raising anytime soon?` }, ask,
      ],
    };
  }

  const raises = engine.get().usable.filter((r) => fits(r, lead) && r.date <= today && r.date > addDays(today, -21) && amount(r)).map((raise) => ({ raise, ...engine.score(raise, today) })).sort((a, b) => b.score - a.score).slice(0, 3).map((p) => p.raise);
  if (!raises.length) return { note: `No raise in the last 21 days for ${market}. Collect new raises, or choose a wider market.`, messages: [] };
  const show = (r) => `${r.name} (${amount(r)})`, quiet = raises.find((r) => r.status === 'Filed');
  return {
    note: '', proof: raises.map((r) => ({ name: r.name, url: r.filing?.url || r.press })),
    messages: [
      { when: 'First message', body: shorten((some) => `${hi}${join(some.map(show))} ${some.length === 1 ? 'just raised money' : 'all just raised money'}.${quiet && some.includes(quiet) ? ` ${quiet.name} hasn't announced it; I found it in an SEC filing.` : ''} ${WHY[lead.kind] ?? WHY.other}? I can send you this week's raises for your market, free.`, raises).replace(' all just raised', raises.length === 2 ? ' both just raised' : ' all just raised') },
      { when: 'Once, after 4 days', body: `${hi}just bumping this in case it got buried. Should I send you this week's raises for your market?` }, ask,
    ],
  };
}

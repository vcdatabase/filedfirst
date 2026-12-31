// The week in one page, and one page for each kind of buyer.
import { trail } from './insight-pages.js';
import { announcedTable, brand, crumbs, day, esc, facts, industry, num, offer, plural, raisesTable, signup, trackKey, usd } from './parts.js';
import { marketName, slugOf } from './words.js';

const back = (date, days) => new Date(Date.parse(date) - days * 864e5).toISOString().slice(0, 10);
const worth = (list, of) => list.reduce((n, r) => n + (of(r) ?? 0), 0);
const byRaised = (list) => [...list].sort((a, b) => b.raised - a.raised);

export function weekPage(ctx, d, records, told) {
  const to = records[0].date, from = back(to, 6), filed = records.filter((r) => r.date >= from), end = told.to < to ? told.to : to, said = told.announced.filter((r) => r.date >= back(end, 6) && r.date <= end), quiet = filed.filter((r) => !r.announcement);
  const count = new Map(); for (const r of [...filed, ...said]) for (const m of r.markets ?? []) count.set(m, (count.get(m) ?? 0) + 1);
  const known = new Set(d.markets.map((m) => m.name)), top = [...count].filter(([m, n]) => known.has(m) && n > 1).sort((a, b) => b[1] - a[1]).slice(0, 8), biggest = byRaised(filed)[0];
  return {
    title: `Startups funded this week: ${day(from).replace(/, \d{4}$/, '')} to ${day(to)} | ${ctx.config.name}`,
    description: `${plural(filed.length, 'startup raise')} worth ${usd(worth(filed, (r) => r.raised))} in SEC filings, and the newest announcements with their investors. Free, updated daily.`,
    data: [trail(ctx, [['Home', ''], ['This week', 'this-week']])],
    body: `${crumbs(ctx, [['Home', ''], ['This week']])}
<h1>Startups funded this week</h1>
<p class="lead">The seven days to ${day(to)}, from new SEC filings. The largest is ${esc(brand(biggest.name))}, with ${usd(biggest.raised)}.</p>
${facts([['Raises filed', num(filed.length)], ['Reported so far', usd(worth(filed, (r) => r.raised))], ['No announcement found', num(quiet.length)], said.length && ['Announced', num(said.length), `${day(back(end, 6)).replace(/, \d{4}$/, '')} to ${day(end)}`]])}
<section aria-labelledby="big"><div class="head"><h2 id="big">The largest filings</h2><a href="${ctx.to('raises')}">See every new filing</a></div>${trackKey}
${raisesTable(ctx, byRaised(filed).slice(0, 12))}</section>
${said.length ? `<section aria-labelledby="news"><div class="head"><h2 id="news">The largest announcements</h2><a href="${ctx.to('announced')}">See every announcement</a></div>
${announcedTable(ctx, [...said].sort((a, b) => (b.usd ?? 0) - (a.usd ?? 0)).slice(0, 12))}</section>` : ''}
${top.length ? `<section aria-labelledby="where"><h2 id="where">Which markets were busy?</h2><ul class="tags">${top.map(([m, n]) => `<li><a href="${ctx.to(`markets/${slugOf(marketName(m))}`)}">${esc(marketName(m))}</a> ${num(n)}</li>`).join('')}</ul><p class="note">Filings and announcements together. A startup can be in more than one market.</p></section>` : ''}
<p class="note">A filing says how much a company has raised so far, which can be part of a larger round. Some raises are in both tables.</p>
${signup(ctx)}
${offer(ctx)}`,
  };
}

export const USES = [
  { slug: 'recruiters', name: 'Leads for recruiters', title: 'Startups that just raised, for recruiters', h1: 'Find startups that can hire now', lead: 'New money often goes into the team. See who raised, before the roles reach every job board.',
    why: ['Contact a startup while it is still planning the team.', 'Sort by amount: a larger raise usually means more roles.', 'Open the company\'s website to see which roles are open before you write.'],
    say: 'Name the role you fill best and one person you could introduce. Don\'t mention the raise if it was not announced.' },
  { slug: 'agencies', name: 'Leads for agencies', title: 'Startups that just raised, for agencies', h1: 'Find startups with a new budget', lead: 'A startup that has just raised often needs a website, a brand, software or customers. See who they are this week.',
    why: ['Start with raises that have no announcement: fewer people are writing to them.', 'Filter by market and place, so every company fits what you sell.', 'Check the website first. What is missing there is the reason to write.'],
    say: 'Point to one thing on their website you would improve, and how. Don\'t mention the raise if it was not announced.' },
];

export function usePage(ctx, d, records, use) {
  const pick = byRaised(records.filter((r) => !r.announcement && r.website && r.about)).slice(0, 10);
  return {
    title: `${use.title} | ${ctx.config.name}`, description: `${use.lead} ${plural(records.length, 'new raise')} from SEC filings, each with the proof. Browse free.`,
    data: [trail(ctx, [['Home', ''], [use.name, `for/${use.slug}`]])],
    body: `${crumbs(ctx, [['Home', ''], [use.name]])}
<h1>${use.h1}</h1>
<p class="lead">${use.lead}</p>
<p><a class="button" href="${ctx.to('pricing')}">Get a free list</a> <a href="${ctx.to('raises')}">Browse all ${num(records.length)}</a></p>
<section aria-labelledby="now"><h2 id="now">New raises with no announcement found</h2>${trackKey}
${raisesTable(ctx, pick)}</section>
<section aria-labelledby="how"><h2 id="how">How to use the list</h2><ul class="plain">${use.why.map((w) => `<li>${w}</li>`).join('')}</ul></section>
<section aria-labelledby="say"><h2 id="say">What to write</h2><p>${use.say} <a href="${ctx.to('guides/how-to-contact-a-startup-that-just-raised')}">See four templates</a></p></section>
<section aria-labelledby="not"><h2 id="not">What we don't sell</h2><p>No personal email addresses or phone numbers. You get the company, its website, the amount, the dates and a link to the filing. You find the right person yourself.</p></section>
${signup(ctx)}
${offer(ctx)}`,
  };
}

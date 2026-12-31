// Pages made from store/insights.json: markets, places, rounds, investors, the yearly report and the round size checker.
// That file holds counts and medians, worked out from the owner's list of raises by src/insights.js.
import { announcedCards, bars, biggestTable, columns, crumbs, day, esc, facts, faq, faqData, firmsTable, investorCards, investorsTable, list, marketCards, monthName, num, offer, pct, plural, ranges, roundsTable, signup, usd } from './parts.js';
import { finder, inline, marketName, placeName, slugOf } from './words.js';

const year = (d) => d.to.slice(0, 4);
const period = (d) => `${day(d.from)} to ${day(d.to)}`;
const MIDDLE = 'The middle raise is the median: half were bigger and half were smaller. The usual range leaves out the smallest and the largest quarter.';

/** Says where the numbers come from, on every page that shows them. */
const source = (ctx, d, s) => `<p class="note">Counted from the ${num(s.count)} raises in our records, announced ${period(d)}. ${num(s.stated)} of them gave an amount. No list has every raise. <a href="${ctx.to('about#numbers')}">How we count</a></p>`;
const dataset = (ctx, d, name, description, place = '') => ({ '@type': 'Dataset', name, description, url: ctx.url, temporalCoverage: `${d.from}/${d.to}`, ...(place && { spatialCoverage: place }), isAccessibleForFree: true, creator: { '@type': 'Organization', name: ctx.config.name, url: `${ctx.config.url}/` }, license: `${ctx.config.url}/terms/` });
export const trail = (ctx, items) => ({ '@type': 'BreadcrumbList', itemListElement: items.map(([name, path], i) => ({ '@type': 'ListItem', position: i + 1, name, item: `${ctx.config.url}/${path ? `${path}/` : ''}` })) });

/** Plain sentences about what is unusual here. Each one is worked out from the counts. */
function standsOut(s, all, d, { subject, rounds, of = 'all startups' }) {
  const said = [], full = d.months.slice(0, -1), most = Math.max(...full.map((_, i) => s.months[i]));
  if (s.median && all.median) said.push(s.median === all.median ? `The middle raise was ${usd(s.median)}, the same as for ${of}.` : `The middle raise was ${usd(s.median)}, ${s.median > all.median ? 'more' : 'less'} than the ${usd(all.median)} for ${of}.`);
  const round = [...s.rounds].sort((a, b) => b.count - a.count)[0];
  if (rounds && round?.count > 4) said.push(`${round.name} was the most common round, with ${plural(round.count, 'raise')}.`);
  if (full.filter((_, i) => s.months[i] === most).length === 1) said.push(`${monthName(full[full.findIndex((_, i) => s.months[i] === most)]).split(' ')[0]} was the busiest month, with ${plural(most, 'raise')}.`);
  if (s.countries?.length > 1) said.push(`${pct(s.countries[0].count / s.count)} of the raises were by companies in ${/^(United|Neth)/.test(s.countries[0].name) ? 'the ' : ''}${s.countries[0].name}.`);
  if (s.investors?.[0]?.count > 2) said.push(`${s.investors[0].name} took part in the most ${subject} raises: ${num(s.investors[0].count)}.`);
  return said;
}

/** The numbers, charts and tables that markets, places and rounds share. */
function numbers(ctx, d, s, find, { name, subject, rounds = true, markets = true, countries = true, cities = true }) {
  return `${facts([['Raises', num(s.count), `${num(s.companies)} companies`], ['Middle raise', s.median ? usd(s.median) : 'Too few', s.low ? `Half are between ${usd(s.low)} and ${usd(s.high)}` : ''], ['Total raised', usd(s.usd), `${num(s.stated)} raises gave an amount`]])}
<section aria-labelledby="stands"><h2 id="stands">What stands out</h2><ul class="said">${standsOut(s, d.all, d, { subject, rounds }).map((line) => `<li>${esc(line)}</li>`).join('')}</ul></section>
<div class="two"><section aria-labelledby="months"><h2 id="months">Raises by month</h2>${columns(d.months, s.months, `Raises announced per month: ${d.months.map((m, i) => `${monthName(m)} ${s.months[i]}`).join(', ')}`)}<p class="note">${monthName(d.months.at(-1)).split(' ')[0]} runs to ${day(d.to)}.</p></section>
${rounds ? `<section aria-labelledby="sizes"><h2 id="sizes">Typical round sizes</h2>${roundsTable(s.rounds)}<p class="note">${MIDDLE} <a href="${ctx.to('round-size-checker')}">Compare your own round</a></p></section>` : `<section aria-labelledby="ci"><h2 id="ci">Cities</h2>${bars(ctx, s.cities.map((c) => ({ ...c, path: find.city(c.name) })))}</section>`}</div>
<div class="two">${s.investors.length > 2 ? `<section aria-labelledby="active"><h2 id="active">Most active investors</h2>${investorsTable(ctx, s.investors)}</section>` : ''}
${s.biggest.length > 2 ? `<section aria-labelledby="big"><h2 id="big">Biggest raises</h2>${biggestTable(ctx, s.biggest)}</section>` : ''}</div>
<div class="two">${markets ? `<section aria-labelledby="mk"><h2 id="mk">Markets</h2>${bars(ctx, s.markets.filter((m) => marketName(m.name) !== name).slice(0, 8).map((m) => ({ name: marketName(m.name), count: m.count, path: find.market(m.name), note: m.median ? `Middle raise ${usd(m.median)}` : '' })))}</section>` : ''}
${countries && s.countries.length > 1 ? `<section aria-labelledby="ct"><h2 id="ct">Countries</h2>${bars(ctx, s.countries.map((c) => ({ ...c, path: find.country(c.name) })))}</section>` : cities ? `<section aria-labelledby="ci"><h2 id="ci">Cities</h2>${bars(ctx, s.cities.map((c) => ({ ...c, path: find.city(c.name) })))}</section>` : ''}</div>`;
}

const sizeAnswer = (s, round) => { const r = s.rounds.find((x) => x.name === round); return r?.median ? `The middle ${round} was ${usd(r.median)}${r.low ? `, and half were between ${usd(r.low)} and ${usd(r.high)}` : ''}. That is from ${plural(r.stated, 'round')} with a stated amount.` : ''; };

function questions(s, name, d) {
  const items = [[`How many ${name} raised money in ${year(d)}?`, `Our records have ${num(s.count)} raises by ${num(s.companies)} companies, announced ${period(d)}. The true number is higher, because some raises are never announced.`]];
  for (const round of ['Seed', 'Series A']) { const answer = sizeAnswer(s, round); if (answer) items.push([`How big is a typical ${round} round for ${name}?`, answer]); }
  if (s.investors.length > 2) items.push([`Who invests in ${name}?`, `The investors named in the most raises were ${esc(list(s.investors.slice(0, 5).map((i) => i.name)))}.`]);
  return items;
}

export function marketPage(ctx, d, m, told) {
  const name = marketName(m.name), low = inline(name), find = finder(d), Y = year(d), startups = `${low} startups`;
  const seed = m.rounds.find((r) => r.name === 'Seed'), a = m.rounds.find((r) => r.name === 'Series A'), items = questions(m, startups, d), fresh = (told?.announced ?? []).filter((r) => r.markets.includes(m.name)).slice(0, 6);
  const description = `${plural(m.count, `${low} raise`)} in ${Y}: the middle raise was ${usd(m.median)}${seed?.median ? `, a typical seed round ${usd(seed.median)}` : ''}${a?.median ? ` and a Series A ${usd(a.median)}` : ''}. See the most active investors and the biggest rounds.`;
  return {
    title: `${name} startup funding ${Y}: ${plural(m.count, 'raise')} | ${ctx.config.name}`, description,
    data: [dataset(ctx, d, `${name} startup funding ${Y}`, description), trail(ctx, [['Home', ''], ['Markets', 'markets'], [name, ctx.path]]), faqData(items)],
    body: `${crumbs(ctx, [['Home', ''], ['Markets', 'markets'], [name]])}
<h1>${esc(name)} startup funding in ${Y}</h1>
<p class="lead">${plural(m.count, 'raise')} by ${esc(startups)}, how big they were, and who invested.</p>
${numbers(ctx, d, m, find, { name, subject: low })}
${fresh.length > 2 ? `<section aria-labelledby="fresh"><h2 id="fresh">Newest ${esc(low)} raises</h2>${announcedCards(ctx, fresh)}<p class="after"><a href="${ctx.to('announced')}?market=${encodeURIComponent(name)}">See all from the last weeks</a></p></section>` : ''}
${faq(items)}
${source(ctx, d, m)}
${offer(ctx, name)}`,
  };
}

export function placePage(ctx, d, p) {
  const find = finder(d), Y = year(d), here = placeName(p), items = questions(p, `startups in ${here}`, d), seed = p.rounds.find((r) => r.name === 'Seed');
  const description = `${plural(p.count, 'startup raise')} in ${here} in ${Y}. The middle raise was ${usd(p.median)}${seed?.median ? ` and a typical seed round ${usd(seed.median)}` : ''}. See the top markets, the most active investors and the biggest rounds.`;
  const inside = p.inside && d.places.find((q) => q.kind !== 'city' && q.name.replace(/ State$/, '') === p.inside), crumb = [['Home', ''], ['Places', 'places'], ...(inside ? [[inside.name, `places/${inside.slug}`]] : []), [p.name, ctx.path]];
  return {
    title: `${p.name} startup funding ${Y}: ${plural(p.count, 'raise')} | ${ctx.config.name}`, description,
    data: [dataset(ctx, d, `Startup funding in ${here}, ${Y}`, description, p.name), trail(ctx, crumb), faqData(items)],
    body: `${crumbs(ctx, crumb)}
<h1>Startup funding in ${esc(here)}, ${Y}</h1>
<p class="lead">${plural(p.count, 'raise')} by startups in ${esc(here)}, how big they were, and who invested.</p>
${numbers(ctx, d, p, find, { name: p.name, subject: p.name, countries: false, cities: p.kind !== 'city' })}
${faq(items)}
${source(ctx, d, p)}
${offer(ctx)}`,
  };
}

export function roundPage(ctx, d, r) {
  const find = finder(d), Y = year(d), i = d.rounds.indexOf(r), next = d.rounds[i + 1], before = d.rounds[i - 1], one = r.name;
  const markets = r.markets.filter((m) => m.median).slice(0, 10), ranked = [...markets].sort((a, b) => b.median - a.median);
  const items = [[`What is the average ${one} in ${Y}?`, `The middle ${one} was ${usd(r.median)}. Half were between ${usd(r.low)} and ${usd(r.high)}. We use the middle one because a few very large rounds pull an average up.`],
    ...(ranked.length > 3 ? [[`Which markets have the biggest ${one} rounds?`, `Of the ${ranked.length} markets with the most ${one} rounds, ${esc(marketName(ranked[0].name))} had the highest middle round (${usd(ranked[0].median)}) and ${esc(marketName(ranked.at(-1).name))} the lowest (${usd(ranked.at(-1).median)}).`]] : []),
    ...(next ? [[`How much bigger is a ${next.name}?`, `The middle ${next.name} was ${usd(next.median)}, about ${Number((next.median / r.median).toFixed(1))} times the middle ${one}.`]] : [])];
  const description = `The middle ${one} was ${usd(r.median)} in ${Y}, and half were between ${usd(r.low)} and ${usd(r.high)}. From ${num(r.count)} rounds, with sizes by market and the most active ${one} investors.`;
  return {
    title: `Average ${one} size in ${Y}: ${usd(r.median)} median | ${ctx.config.name}`, description,
    data: [dataset(ctx, d, `${one} round sizes ${Y}`, description), trail(ctx, [['Home', ''], ['Round sizes', 'rounds'], [one, ctx.path]]), faqData(items)],
    body: `${crumbs(ctx, [['Home', ''], ['Round sizes', 'rounds'], [one]])}
<h1>How big is ${/^[AEIOU]/.test(one) ? 'an' : 'a'} ${esc(one)} in ${Y}?</h1>
<p class="lead">The middle ${esc(one)} was <b>${usd(r.median)}</b>. Half were between ${usd(r.low)} and ${usd(r.high)}.</p>
${markets.length > 3 ? `<section aria-labelledby="bym"><h2 id="bym">${esc(one)} size by market</h2><div class="sheet"><table><thead><tr><th scope="col">Market</th><th scope="col" class="n">Rounds</th><th scope="col" class="n">Middle ${esc(one)}</th></tr></thead><tbody>${ranked.map((m) => `<tr><th scope="row">${find.market(m.name) ? `<a href="${ctx.to(find.market(m.name))}">${esc(marketName(m.name))}</a>` : esc(marketName(m.name))}</th><td class="n">${num(m.count)}</td><td class="n"><b>${usd(m.median)}</b></td></tr>`).join('')}</tbody></table></div></section>` : ''}
${numbers(ctx, d, r, find, { name: '', subject: one, rounds: false, markets: false })}
<p>${before ? `<a href="${ctx.to(`rounds/${before.slug}`)}">${esc(before.name)}: ${usd(before.median)}</a>` : ''}${before && next ? ' and ' : ''}${next ? `<a href="${ctx.to(`rounds/${next.slug}`)}">${esc(next.name)}: ${usd(next.median)}</a>` : ''} are the rounds next to it.</p>
${faq(items)}
${source(ctx, d, r)}
${offer(ctx)}`.replace(/ are the rounds next to it/, before && next ? ' are the rounds next to it' : ' is the round next to it'),
  };
}

export function marketsIndex(ctx, d) {
  const Y = year(d), up = d.changes.filter((c) => c.shareNow > c.shareThen), down = d.changes.filter((c) => c.shareNow < c.shareThen), link = (c) => `<a href="${ctx.to(finder(d).market(c.name) || 'markets')}">${esc(marketName(c.name))}</a> (${pct(c.shareThen)} to ${pct(c.shareNow)})`;
  return {
    title: `Startup funding by market, ${Y} | ${ctx.config.name}`, description: `${d.markets.length} markets compared: raises in ${Y}, typical size and the most active investors, from AI and SaaS to ${inline(marketName(d.markets.at(-1).name))}.`,
    data: [trail(ctx, [['Home', ''], ['Markets', 'markets']])],
    body: `${crumbs(ctx, [['Home', ''], ['Markets']])}
<h1>Markets</h1>
<p class="lead">How much startups raised in ${d.markets.length} markets in ${Y}. Open one to see round sizes, investors and the biggest raises.</p>
${up.length || down.length ? `<p class="said">Comparing the first half of the year with the second, a bigger share of raises went to ${list(up.map(link))}${down.length ? `, and a smaller share to ${list(down.map(link))}` : ''}.</p>` : ''}
<div class="sheet"><table class="sort"><thead><tr><th scope="col">Market</th><th scope="col" class="n">Raises</th><th scope="col" class="n">Middle raise</th><th scope="col" class="n wide">Middle seed</th><th scope="col" class="n wide">Middle Series A</th></tr></thead><tbody>${d.markets.map((m) => `<tr><th scope="row"><a href="${ctx.to(`markets/${slugOf(marketName(m.name))}`)}">${esc(marketName(m.name))}</a></th><td class="n" data-v="${m.count}">${num(m.count)}</td><td class="n" data-v="${m.median ?? 0}"><b>${usd(m.median)}</b></td>${['Seed', 'Series A'].map((name) => { const r = m.rounds.find((x) => x.name === name); return `<td class="n wide" data-v="${r?.median ?? 0}">${r?.median ? usd(r.median) : 'Too few'}</td>`; }).join('')}</tr>`).join('')}</tbody></table></div>
<p class="note">A company can be in more than one market. ${MIDDLE}</p>
${source(ctx, d, d.all)}
${signup(ctx)}`,
  };
}

export function placesIndex(ctx, d) {
  const Y = year(d), kinds = [['country', 'Countries'], ['state', 'US states'], ['city', 'Cities']];
  return {
    title: `Startup funding by country, state and city, ${Y} | ${ctx.config.name}`, description: `Raises and typical sizes in ${d.places.length} places in ${Y}, from the United States and India to ${d.places.at(-1).name}. See each place's top markets and investors.`,
    data: [trail(ctx, [['Home', ''], ['Places', 'places']])],
    body: `${crumbs(ctx, [['Home', ''], ['Places']])}
<h1>Places</h1>
<p class="lead">Where startups raised money in ${Y}. Open a place to see its markets, investors and biggest raises.</p>
<div class="two">${kinds.map(([kind, title]) => `<section aria-labelledby="${kind}"><h2 id="${kind}">${title}</h2>${bars(ctx, d.places.filter((p) => p.kind === kind).map((p) => ({ name: p.name, count: p.count, path: `places/${p.slug}`, note: `Middle raise ${usd(p.median)}` })))}</section>`).join('')}</div>
${source(ctx, d, d.all)}
${signup(ctx)}`,
  };
}

export function roundsIndex(ctx, d) {
  const Y = year(d), items = ['Seed', 'Series A', 'Series B'].map((name) => [`How big is a ${name} round in ${Y}?`, sizeAnswer(d.all, name)]), first = d.rounds.find((r) => r.name === 'Seed'), a = d.rounds.find((r) => r.name === 'Series A');
  return {
    title: `Startup round sizes in ${Y}: Pre-Seed to Series D | ${ctx.config.name}`, description: `The middle seed round was ${usd(first.median)} and the middle Series A ${usd(a.median)} in ${Y}. Typical sizes for six rounds, by market and place.`,
    data: [trail(ctx, [['Home', ''], ['Round sizes', 'rounds']]), dataset(ctx, d, `Startup round sizes ${Y}`, `Middle and usual range of ${d.rounds.length} startup funding rounds in ${Y}.`), faqData(items)],
    body: `${crumbs(ctx, [['Home', ''], ['Round sizes']])}
<h1>How big are startup rounds in ${Y}?</h1>
<p class="lead">From the middle ${esc(d.rounds[0].name)} of ${usd(d.rounds[0].median)} to the middle ${esc(d.rounds.at(-1).name)} of ${usd(d.rounds.at(-1).median)}.</p>
<div class="sheet"><table><thead><tr><th scope="col">Round</th><th scope="col" class="n">Rounds</th><th scope="col" class="n">Middle round</th><th scope="col" class="n">Usual range</th></tr></thead><tbody>${d.rounds.map((r) => `<tr><th scope="row"><a href="${ctx.to(`rounds/${r.slug}`)}">${esc(r.name)}</a></th><td class="n">${num(r.count)}</td><td class="n"><b>${usd(r.median)}</b></td><td class="n">${usd(r.low)} to ${usd(r.high)}</td></tr>`).join('')}</tbody></table></div>
${ranges(ctx, d.rounds)}
<p class="note">${MIDDLE} Raising yourself? <a href="${ctx.to('round-size-checker')}">Compare your round with others in your market</a>.</p>
${faq(items)}
${source(ctx, d, d.all)}
${signup(ctx)}`,
  };
}

export function investorsPage(ctx, d) {
  const Y = year(d);
  return {
    title: `The ${d.investors.length} most active startup investors of ${Y} | ${ctx.config.name}`, description: `${list(d.investors.slice(0, 3).map((i) => i.name))} took part in the most startup raises in ${Y}. See ${d.investors.length} investors, how active they are now and their main markets.`,
    data: [trail(ctx, [['Home', ''], ['Investors', 'investors']]), dataset(ctx, d, `Most active startup investors ${Y}`, `${d.investors.length} investors ranked by the number of startup raises they took part in.`)],
    body: `${crumbs(ctx, [['Home', ''], ['Investors']])}
<h1>The most active startup investors of ${Y}</h1>
<p class="lead">Ranked by how many raises named them, ${period(d)}. Pace compares the last 90 days with the 90 days before.</p>
<form id="firm-filters" class="filters" hidden><div class="bar"><div class="grow"><label class="sr" for="firm-q">Investor or market</label><input id="firm-q" type="search" placeholder="Investor or market" autocomplete="off"></div><div><label class="sr" for="firm-market">Market</label><select id="firm-market"><option value="">All markets</option>${[...d.investors.flatMap((i) => i.markets).reduce((n, m) => n.set(m, (n.get(m) ?? 0) + 1), new Map())].sort((x, y) => x[0].localeCompare(y[0])).map(([m, n]) => `<option value="${esc(m)}">${esc(m)} (${n})</option>`).join('')}</select></div><div><label class="sr" for="firm-turn">Pace</label><select id="firm-turn"><option value="">Any pace</option><option value="up">Investing more than before</option><option value="same">Same as before</option><option value="down">Investing less than before</option></select></div></div><div class="tools"><p id="firm-count" class="note" role="status"></p></div></form>
${firmsTable(ctx, d.investors)}
<p id="firm-none" hidden>No investor matches. Choose another market or try a shorter word.</p><p class="after"><button type="button" class="quiet" id="firm-more" hidden>Show more</button></p>
<p>Need more than ${d.investors.length}? <a href="${esc(ctx.tag('https://vclistnetwork.com/investors/', 'investors'))}">VCListNetwork has investor lists by market, country and stage</a>.</p>
${source(ctx, d, d.all)}
${signup(ctx)}`,
  };
}

export function investorPage(ctx, d, i, f, slug) {
  const Y = year(d), rank = d.investors.indexOf(i) + 1, find = finder(d), where = list([...new Set(f.offices.map((o) => o.replace(/ \([^)]+\)/, '')))]), profile = ctx.tag(i.url, 'investor'), markets = i.markets.map((name) => [name, d.markets.find((m) => marketName(m.name) === name)]).filter(([, m]) => m);
  const alike = d.investors.filter((x) => x !== i && !f.with.some((w) => w.name === x.name)).map((x) => ({ x, same: x.markets.filter((m) => i.markets.includes(m)).length })).filter((p) => p.same).sort((p, q) => q.same - p.same || Math.abs(p.x.count - i.count) - Math.abs(q.x.count - i.count)).slice(0, 3).map((p) => p.x);
  const pace = i.last90 > i.previous90 * 1.25 ? 'Faster than' : i.last90 < i.previous90 * 0.75 ? 'Slower than' : 'About as fast as';
  const description = `${i.name} took part in ${plural(i.count, 'startup raise')} in ${Y}, ${num(i.last90)} of them in the last 90 days. See the newest deals, who it invests with and what it looks for.`;
  return {
    title: `${i.name}: ${plural(i.count, 'investment')} in ${Y} | ${ctx.config.name}`, description,
    data: [trail(ctx, [['Home', ''], ['Investors', 'investors'], [i.name, ctx.path]]), { '@type': 'Organization', name: i.name, ...(f.website && { url: f.website }), ...(f.about && { description: f.about }) }],
    body: `${crumbs(ctx, [['Home', ''], ['Investors', 'investors'], [i.name]])}
<h1>${esc(i.name)}</h1>
${f.about ? `<p class="lead">${esc(f.about)}</p>` : ''}
<div class="file">${facts([[`Raises in ${Y}`, num(i.count), `Number ${rank} of ${d.investors.length} on our list`], ['Last 90 days', num(i.last90), `${pace} the 90 days before (${num(i.previous90)})`], ['Newest raise', day(i.last)], f.stages.length && ['Invests at', f.stages.length > 2 ? `${f.stages[0]} to ${f.stages.at(-1)}` : f.stages.join(' and ')], where && ['Offices', where], f.founded && ['Founded', String(f.founded)]])}
<p><a class="button" href="${esc(profile)}">Full profile on VCListNetwork</a>${f.website ? ` <a href="${esc(f.website)}" rel="noopener nofollow">${esc(f.website.replace(/^https?:\/\/(www\.)?|\/$/g, ''))}</a>` : ''}</p></div>
${f.rounds.length ? `<section aria-labelledby="deals"><h2 id="deals">Newest deals</h2><div class="sheet"><table><thead><tr><th scope="col">Startup</th><th scope="col">Round</th><th scope="col" class="n">Raised</th><th scope="col" class="wide">Announced</th></tr></thead><tbody>${f.rounds.map((r) => `<tr><th scope="row"><a href="${esc(ctx.tag(r.url, 'investor_deal'))}">${esc(r.startup)}</a><small>${day(r.date)}</small></th><td>${esc(!r.round || r.round === 'Undisclosed' ? 'Not stated' : r.round)}</td><td class="n"><b>${esc(r.amount || 'Not stated')}</b></td><td class="wide">${day(r.date)}</td></tr>`).join('')}</tbody></table></div><p class="note">The amount is the whole round, not this investor's part.</p></section>` : ''}
${f.with.length ? `<section aria-labelledby="with"><h2 id="with">Often invests with</h2>${investorCards(ctx, f.with.slice(0, 6).map((w) => ({ name: w.name, rounds: w.rounds, url: `https://vclistnetwork.com/firms/${w.slug}/` })), (w) => `${plural(w.rounds, 'shared round')} in ${Y}`)}</section>` : ''}
${alike.length > 1 ? `<section aria-labelledby="alike"><h2 id="alike">Investors with the same markets</h2>${investorCards(ctx, alike, (x) => `${plural(x.count, 'raise')}, mostly ${esc(list(x.markets.map(inline)))}`)}</section>` : ''}
${markets.length ? `<section aria-labelledby="mk"><h2 id="mk">Mostly invests in</h2>${marketCards(ctx, markets.map(([, m]) => ({ ...m, path: find.market(m.name) })))}</section>` : ''}
<section class="offer"><h2>Raising a round?</h2><p>Choose your market, round and country, and see up to ten investors who backed startups like yours this year.</p><p><a class="button" href="${esc(ctx.tag('https://vclistnetwork.com/find-my-investors/', 'investor'))}">Find my investors</a></p></section>
<p class="note">Counted from announcements that name ${esc(i.name)}, ${period(d)}. Real numbers can be higher, because not every deal is announced. <a href="${ctx.to('about#numbers')}">How we count</a></p>`,
  };
}

export function report(ctx, d) {
  const Y = year(d), a = d.all, find = finder(d), up = d.changes.filter((c) => c.shareNow > c.shareThen), down = d.changes.filter((c) => c.shareNow < c.shareThen), top = d.markets.slice(0, 10), us = a.countries.find((c) => c.name === 'United States');
  const seed = a.rounds.find((r) => r.name === 'Seed'), A = a.rounds.find((r) => r.name === 'Series A'), items = [[`How many startups raised money in ${Y}?`, `Our records have ${num(a.count)} raises by ${num(a.companies)} companies, announced ${period(d)}. The true number is higher.`], ['May I use these numbers?', 'Yes. Quote any number or chart and link to this page.'], ['Why do other reports show different totals?', 'Each one collects its own list and decides what counts as a startup. Totals depend on that. Typical round sizes are easier to compare.']];
  const description = `${num(a.count)} startup raises in ${Y}: the middle seed round was ${usd(seed.median)} and Series A ${usd(A.median)}. Which markets grew, where the raises were and who invested most.`;
  return {
    title: `Startup funding in ${Y}: what ${num(a.count)} raises show | ${ctx.config.name}`, description, type: 'article',
    data: [{ '@type': 'Article', headline: `Startup funding in ${Y}: what ${num(a.count)} raises show`, description, datePublished: ctx.config.published, dateModified: ctx.config.published, author: { '@type': 'Person', name: ctx.config.owner }, publisher: { '@type': 'Organization', name: ctx.config.name }, mainEntityOfPage: ctx.url }, dataset(ctx, d, `Startup funding ${Y}`, description), trail(ctx, [['Home', ''], [`Startup funding in ${Y}`, ctx.path]]), faqData(items)],
    body: `${crumbs(ctx, [['Home', ''], [`Startup funding in ${Y}`]])}
<h1>Startup funding in ${Y}: what ${num(a.count)} raises show</h1>
<p class="lead">We counted every startup raise in our records from ${period(d)}. Here is what they have in common, and what changed during the year.</p>
<ol class="findings">
<li><b>A seed round is about ${usd(seed.median)}, a Series A about ${usd(A.median)}.</b> Half of all seed rounds were between ${usd(seed.low)} and ${usd(seed.high)}.</li>
${up.length ? `<li><b>${esc(list(up.map((c) => marketName(c.name))))} grew.</b> ${up.map((c) => `${esc(marketName(c.name))} went from ${pct(c.shareThen)} of raises in the first half to ${pct(c.shareNow)} in the second.`).join(' ')}</li>` : ''}
${down.length ? `<li><b>${esc(list(down.map((c) => marketName(c.name))))} shrank.</b> ${down.map((c) => `It went from ${pct(c.shareThen)} to ${pct(c.shareNow)}.`).join(' ')}</li>` : ''}
<li><b>${pct(us.count / a.count)} of the raises were in the United States.</b> The ${esc(a.countries[1].name)} and ${esc(a.countries[2].name)} followed, with ${num(a.countries[1].count)} and ${num(a.countries[2].count)}.</li>
<li><b>${esc(d.investors[0].name)} invested most often.</b> It took part in ${num(d.investors[0].count)} raises, ahead of ${esc(d.investors[1].name)} (${num(d.investors[1].count)}) and ${esc(d.investors[2].name)} (${num(d.investors[2].count)}).</li>
</ol>
<section aria-labelledby="months"><h2 id="months">Raises by month</h2>${columns(d.months, a.months, `Raises announced per month: ${d.months.map((m, i) => `${monthName(m)} ${a.months[i]}`).join(', ')}`)}<p class="note">${monthName(d.months.at(-1)).split(' ')[0]} runs to ${day(d.to)}.</p></section>
<section aria-labelledby="sizes"><h2 id="sizes">Round sizes</h2>${roundsTable(a.rounds)}<p class="note">${MIDDLE} <a href="${ctx.to('rounds')}">Sizes by market</a></p></section>
<div class="two"><section aria-labelledby="mk"><h2 id="mk">Biggest markets</h2>${bars(ctx, top.map((m) => ({ name: marketName(m.name), count: m.count, path: `markets/${slugOf(marketName(m.name))}`, note: `Middle raise ${usd(m.median)}` })))}<p><a href="${ctx.to('markets')}">All ${d.markets.length} markets</a></p></section>
<section aria-labelledby="ct"><h2 id="ct">Countries</h2>${bars(ctx, a.countries.map((c) => ({ ...c, path: find.country(c.name) })))}<p><a href="${ctx.to('places')}">All ${d.places.length} places</a></p></section></div>
<section aria-labelledby="active"><h2 id="active">Most active investors</h2>${investorsTable(ctx, d.investors.slice(0, 10), { detail: true })}<p><a href="${ctx.to('investors')}">All ${d.investors.length} investors</a></p></section>
<section aria-labelledby="big"><h2 id="big">Biggest raises</h2>${biggestTable(ctx, a.biggest)}</section>
${faq(items)}
${source(ctx, d, a)}
${signup(ctx)}`,
  };
}

export function checker(ctx, d) {
  const Y = year(d), groups = [['All markets', d.all.rounds], ...d.markets.map((m) => [marketName(m.name), m.rounds])].map(([name, rounds]) => [name, rounds.filter((r) => r.low).map((r) => [r.name, r.stated, r.low, r.median, r.high])]).filter(([, rounds]) => rounds.length);
  const seed = groups[0][1].find((r) => r[0] === 'Seed');
  return {
    title: `Startup round size checker ${Y}: is your round typical? | ${ctx.config.name}`, description: `Pick your market and round, enter the amount, and see how it compares with ${num(d.all.stated)} startup raises from ${Y}. Free, no sign-up.`,
    data: [{ '@type': 'WebApplication', name: 'Round size checker', url: ctx.url, applicationCategory: 'BusinessApplication', operatingSystem: 'Any', offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' } }, trail(ctx, [['Home', ''], ['Round size checker', ctx.path]])],
    body: `${crumbs(ctx, [['Home', ''], ['Round sizes', 'rounds'], ['Round size checker']])}
<h1>Is your round typical?</h1>
<p class="lead">Compare it with ${num(d.all.stated)} startup raises from ${Y}.</p>
<form id="checker" class="checker"><div><label for="c-market">Market</label><select id="c-market">${groups.map(([name]) => `<option>${esc(name)}</option>`).join('')}</select></div><div><label for="c-round">Round</label><select id="c-round">${groups[0][1].map(([name]) => `<option${name === 'Seed' ? ' selected' : ''}>${esc(name)}</option>`).join('')}</select></div><div><label for="c-amount">Your amount, in US dollars</label><input id="c-amount" inputmode="decimal" placeholder="4M" autocomplete="off"></div></form>
<div id="answer" class="answer" aria-live="polite"><p><b>The middle Seed round across all markets was ${usd(seed[3])}.</b> Half were between ${usd(seed[2])} and ${usd(seed[4])}.</p></div>
<script type="application/json" id="sizes-data">${JSON.stringify(groups).replace(/</g, '\\u003c')}</script>
<h2>All markets together</h2>
${roundsTable(d.all.rounds)}
<p class="note">${MIDDLE} What you should raise depends on your plan, not on the middle of a list. This is not financial advice.</p>
${source(ctx, d, d.all)}
${signup(ctx)}`,
  };
}

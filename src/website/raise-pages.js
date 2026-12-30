// Pages made from store/filings.jsonl: the home page, the lists of new raises and one page per raise.
import { trail } from './insight-pages.js';
import { brand, crumbs, day, esc, facts, industry, list, monthName, num, offer, pct, plural, raisesTable, shortPlace, signup, usState, usd } from './parts.js';
import { finder, inline, marketName, placeName, slugOf } from './words.js';

/** A short address for every raise that never changes: the first raise of a company gets its name, later ones add the date. */
export function withSlugs(records) {
  const taken = new Set();
  for (const r of [...records].sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id))) {
    const name = slugOf(brand(r.name)) || r.id;
    r.slug = [name, `${name}-${r.date}`, `${name}-${r.id}`].find((s) => !taken.has(s) && !/^\d{4}-\d\d$/.test(s));
    taken.add(r.slug);
    r.words = [r.name, ...(r.markets ?? []).flatMap((m) => [m, marketName(m)])].join(' '); // what the filter on the list looks through, besides what is visible
  }
  return records;
}

const words = (r) => [brand(r.name), r.name, r.about, industry(r.industry), ...(r.markets ?? []).map(marketName), r.place].join(' ').toLowerCase();
const quiet = (records) => records.filter((r) => !r.announcement);
const total = (records) => records.reduce((sum, r) => sum + r.raised, 0);
const dates = (records) => { const all = records.map((r) => r.date).sort(); return all[0] === all.at(-1) ? `on ${day(all[0])}` : `from ${day(all[0])} to ${day(all.at(-1))}`; };

/** Works on the table under it. Without JavaScript the form stays hidden and every row shows. */
function filters(records) {
  const places = [...new Set(records.map((r) => usState(r.region)))].filter(Boolean).sort();
  return `<form id="filters" class="filters" hidden><div class="grow"><label for="q">Company, market or city</label><input id="q" type="search" autocomplete="off"></div><div><label for="region">State or country</label><select id="region"><option value="">All</option>${places.map((p) => `<option>${esc(p)}</option>`).join('')}</select></div><div><label for="min">Raised at least</label><select id="min"><option value="0">Any amount</option><option value="1000000">$1M</option><option value="5000000">$5M</option><option value="10000000">$10M</option><option value="50000000">$50M</option></select></div><div><label for="told">In the news?</label><select id="told"><option value="">Either</option><option value="0">Not found</option><option value="1">Announced</option></select></div><div><label for="sort">Sort by</label><select id="sort"><option value="date">Newest</option><option value="raised">Largest</option></select></div></form><p id="count" class="note" role="status"></p>`;
}
const listOf = (ctx, records) => `${filters(records)}${raisesTable(ctx, records, { id: 'raises' })}<p id="none" hidden>No raise matches. Clear a filter or try a shorter word.</p><p><button id="more" type="button" class="quiet" hidden>Show 100 more</button></p>`;
const FILED = 'The date is the day the filing appeared on the SEC\'s list. The company says how much it has raised so far, and that can be part of a larger round.';

export function home(ctx, d, records) {
  const Y = d.to.slice(0, 4), find = finder(d), recent = records.slice(0, 8), hidden = quiet(records.slice(0, 200)), seed = d.all.rounds.find((r) => r.name === 'Seed'), grew = d.changes.filter((c) => c.shareNow > c.shareThen)[0], now = [...d.investors].sort((a, b) => b.last90 - a.last90)[0], city = d.places.filter((p) => p.kind === 'city')[0];
  const paper = hidden.filter((r) => r.firstSale).sort((a, b) => b.raised - a.raised)[0];
  const questions = [
    ['Who raised money without telling the news?', `${esc(list(hidden.slice().sort((a, b) => b.raised - a.raised).slice(0, 2).map((r) => brand(r.name))))} are the biggest so far.`, 'not-announced', 'See who is quiet'],
    ['How big is a seed round now?', `The middle one is <b>${usd(seed.median)}</b>. Half are between ${usd(seed.low)} and ${usd(seed.high)}.`, 'rounds', 'See every round'],
    ...(grew ? [['Which market is growing?', `${esc(marketName(grew.name))} went from ${pct(grew.shareThen)} to <b>${pct(grew.shareNow)}</b> of all raises during ${Y}.`, 'markets', 'Compare markets']] : []),
    ['Who is investing right now?', `${esc(now.name)} joined <b>${num(now.last90)}</b> raises in 90 days.`, 'investors', `See ${d.investors.length} investors`],
    ['Is my round typical?', `Compare it with ${num(d.all.stated)} raises in your market.`, 'round-size-checker', 'Check your round'],
    ['What happens in my city?', `${esc(city.name)} had ${num(city.count)} raises, more than any other city.`, 'places', 'Find your place'],
  ];
  return {
    title: `${ctx.config.name}: startups that just raised money, from SEC filings`, wide: true,
    description: 'See which startups raised money before the news does. New SEC filings every day, checked against announcements, with round sizes and active investors by market.',
    body: `<section class="hero"><div class="wrap"><div>
<h1>See which startups raised, before the news does.</h1>
<p class="lead">Many companies must tell the US regulator, the SEC, soon after they raise money. We read those filings every day, keep the startups, and check who has been in the news.</p>
<p><a class="button" href="${ctx.to('raises')}">See new raises</a> <a href="#weekly">Get them by email, free</a></p></div>
${paper ? `<a class="paper" href="${ctx.to(`raises/${paper.slug}`)}"><span class="stamp">Not in the news</span><dl><div><dt>Company</dt><dd>${esc(paper.name)}</dd></div><div><dt>Raised so far</dt><dd>$${num(paper.raised)}</dd></div><div><dt>First money in</dt><dd>${day(paper.firstSale)}</dd></div><div><dt>Filed with the SEC</dt><dd>${day(paper.date)}</dd></div></dl></a>` : ''}
</div></section>
<section class="folder" aria-labelledby="latest"><div class="wrap"><h2 id="latest" class="tab">Newest filings</h2>
${raisesTable(ctx, recent)}
<p><a href="${ctx.to('raises')}">See all ${num(records.length)} raises</a></p></div></section>
<div class="wrap">
<section class="ask" aria-labelledby="ask"><h2 id="ask">What do you want to know?</h2><ul>${questions.map(([q, a, path, text]) => `<li><h3>${q}</h3><p>${a}</p><a href="${ctx.to(path)}">${text}</a></li>`).join('')}</ul></section>
<section class="how" aria-labelledby="how"><h2 id="how">Where this comes from</h2><ol><li><b>The filing.</b> A company that raises money privately in the US usually has 15 days to report it to the SEC on a form called Form D. <a href="${ctx.to('guides/what-is-sec-form-d')}">How to read one</a></li><li><b>The check.</b> We leave out investment funds, property and listed companies. Then we look for the company's website and an announcement.</li><li><b>The proof.</b> Every raise links to its filing, so you can check it yourself. When something is not stated, we say so. <a href="${ctx.to('about')}">How we check</a></li></ol></section>
<section aria-labelledby="mk"><h2 id="mk">Explore ${d.markets.length} markets</h2><ul class="tags">${d.markets.map((m) => `<li><a href="${ctx.to(find.market(m.name))}">${esc(marketName(m.name))}</a> ${num(m.count)}</li>`).join('')}</ul><p class="note">Raises in ${Y}, up to ${day(d.to)}.</p></section>
${signup(ctx)}
${offer(ctx)}
</div>`,
  };
}

export function raisesPage(ctx, records, coverage, months) {
  return {
    title: `Startups that just raised money: new SEC filings | ${ctx.config.name}`, description: `Startups funded this month, from their SEC filings: company, amount, city and the day the first money came in. Updated daily, each with a link to the proof.`,
    data: [trail(ctx, [['Home', ''], ['New raises', 'raises']])],
    body: `${crumbs(ctx, [['Home', ''], ['New raises']])}
<h1>Startups that just raised money</h1>
<p class="lead">${plural(records.length, 'raise')} worth ${usd(total(records))}, filed ${dates(records)}.</p>
${listOf(ctx, records)}
<p class="note">${FILED}</p>
${months.length ? `<p>Older raises: ${months.map((m) => `<a href="${ctx.to(`raises/${m}`)}">${monthName(m)}</a>`).join(', ')}</p>` : ''}
${signup(ctx)}
${offer(ctx)}`,
  };
}

export function monthPage(ctx, month, records) {
  const name = monthName(month), top = [...records].sort((a, b) => b.raised - a.raised)[0];
  return {
    title: `Startups funded in ${name}, from SEC filings | ${ctx.config.name}`, description: `${plural(records.length, 'startup raise')} worth ${usd(total(records))} filed in ${name}. The largest was ${brand(top.name)} with ${usd(top.raised)}.`,
    data: [trail(ctx, [['Home', ''], ['New raises', 'raises'], [name, ctx.path]])],
    body: `${crumbs(ctx, [['Home', ''], ['New raises', 'raises'], [name]])}
<h1>Startups that filed a raise in ${name}</h1>
<p class="lead">${plural(records.length, 'raise')} worth ${usd(total(records))}, filed ${dates(records)}.</p>
${listOf(ctx, records)}
<p class="note">${FILED}</p>
${signup(ctx)}`,
  };
}

export function quietPage(ctx, records) {
  const hidden = quiet(records), share = hidden.length / records.length;
  return {
    title: `Startups that raised money quietly: filed, not in the news | ${ctx.config.name}`, description: `${plural(hidden.length, 'startup')} told the SEC about a raise, and we found no announcement. See who they are, how much they raised and what they do.`,
    data: [trail(ctx, [['Home', ''], ['Not in the news', 'not-announced']])],
    body: `${crumbs(ctx, [['Home', ''], ['New raises', 'raises'], ['Not in the news']])}
<h1>They raised money, and it isn't in the news</h1>
<p class="lead">${num(hidden.length)} of our newest ${num(records.length)} raises (${pct(share)}) are in an SEC filing, but we found no announcement.</p>
<p>That can mean the news is still to come, or that the company prefers to stay quiet. If you write to one of them, write about what you offer and don't mention the money. They may not have told anyone. <a href="${ctx.to('guides/how-to-contact-a-startup-that-just-raised')}">How to write to them</a></p>
${listOf(ctx, hidden)}
<p class="note">We search news sites and press releases for a week after each filing. An announcement can still be missed, or come later.</p>
${signup(ctx)}
${offer(ctx)}`,
  };
}

export function raisePage(ctx, d, r, records) {
  const name = brand(r.name), find = finder(d), Y = d.to.slice(0, 4), a = d.all, offered = Number(r.offered) || 0, open = offered > r.raised * 1.02 ? offered - r.raised : 0, first = r.firstSale ? day(r.firstSale) : '', markets = (r.markets ?? []).filter((m) => find.market(m)).slice(0, 4), nearest = markets.length ? [] : [find.sec(r.industry)].filter(Boolean), places = find.address(r.place);
  const size = r.raised >= a.high ? `in the top quarter of the raises announced in ${Y}` : r.raised >= a.median ? `more than the middle raise of ${Y}, which was ${usd(a.median)}` : r.raised >= a.low ? `less than the middle raise of ${Y}, which was ${usd(a.median)}` : `in the smallest quarter of the raises announced in ${Y}`;
  const near = records.filter((x) => x !== r && brand(x.name) !== name).map((x) => ({ x, score: (x.markets ?? []).filter((m) => r.markets?.includes(m)).length * 2 + (x.region === r.region ? 1 : 0) })).filter((n) => n.score).sort((p, q) => q.score - p.score || q.x.raised - p.x.raised).slice(0, 5).map((n) => n.x);
  const story = `${esc(r.name)} told the SEC that it has raised ${usd(r.raised)}${offered ? (open ? `, out of ${usd(offered)} it wants to raise` : ', the full amount it set out to raise') : ''}. ${first ? `The first money came in on ${first}. ` : ''}The filing appeared on ${day(r.date)}.`;
  const back = `mailto:${ctx.config.email}?subject=${encodeURIComponent(`${name} on ${ctx.config.name}`)}&body=${encodeURIComponent(`${ctx.url}\n\nWhat should change, or a link to the announcement:\n`)}`;
  return {
    title: `${name} raised ${usd(r.raised)}${r.round ? ` (${r.round})` : ''}: what the filing says | ${ctx.config.name}`, description: `${name}, ${shortPlace(r)}, reported raising ${usd(r.raised)} to the SEC on ${day(r.date)}.${r.about ? ` ${r.about}` : ''}`.slice(0, 200),
    data: [trail(ctx, [['Home', ''], ['New raises', 'raises'], [name, ctx.path]]), { '@type': 'WebPage', name: `${name} raised ${usd(r.raised)}`, url: ctx.url, datePublished: r.date, about: { '@type': 'Organization', name, ...(r.website && { url: r.website }) } }],
    body: `${crumbs(ctx, [['Home', ''], ['New raises', 'raises'], [name]])}
<h1>${esc(name)} raised ${usd(r.raised)}</h1>
${r.about ? `<p class="lead">${esc(r.about)}</p>` : ''}
<div class="file"><p>${story}</p>
${facts([['Raised so far', usd(r.raised), `$${num(r.raised)}`], open && ['Still open', usd(open)], first && ['First money in', first], ['Filed', day(r.date)], ['Based in', shortPlace(r)], r.round && ['Round', r.round]])}
<p>${[`<a class="button" href="${esc(r.url)}">Read the filing</a>`, r.website && `<a href="${esc(r.website)}" rel="noopener nofollow">${esc(r.website.replace(/^https?:\/\/(www\.)?|\/$/g, ''))}</a>`].filter(Boolean).join(' ')}</p></div>
<section aria-labelledby="news"><h2 id="news">Is it in the news?</h2>${r.announcement ? `<p><span class="stamp told">Announced</span> Yes. <a href="${esc(r.announcement)}" rel="noopener">The announcement</a> agrees with the filing.${r.investors ? ` It names ${esc(r.investors)}.` : ''}</p>` : `<p><span class="stamp">Not in the news</span> ${r.looked ? `We last looked on ${day(r.looked)} and found no announcement.` : 'We found no announcement.'} The company may not have told anyone, so don't open an email with "congratulations on the raise".</p>`}</section>
<section aria-labelledby="size"><h2 id="size">Is that a lot?</h2><p>${usd(r.raised)} is ${size}. <a href="${ctx.to('rounds')}">Typical sizes for every round</a></p></section>
${markets.length || nearest.length || places.length ? `<section aria-labelledby="more-like"><h2 id="more-like">Look around</h2><ul class="tags">${[...markets.map((m) => [find.market(m), `${marketName(m)} funding`]), ...nearest.map((path) => [path, `${industry(r.industry)} funding`]), ...places.map((p) => [`places/${p.slug}`, `Startups in ${placeName(p)}`])].map(([path, text]) => `<li><a href="${ctx.to(path)}">${esc(text)}</a></li>`).join('')}</ul></section>` : ''}
${near.length ? `<section aria-labelledby="near"><h2 id="near">Similar raises</h2>${raisesTable(ctx, near)}</section>` : ''}
<p class="note">Form D doesn't name the round or the investors, except those who joined the board. We leave out people's names. Is this your company? <a href="${esc(back)}">Correct something or send your announcement</a> (${esc(ctx.config.email)}).</p>
${offer(ctx, markets.length ? marketName(markets[0]) : '')}`,
  };
}

export function searchPage(ctx) {
  return {
    title: `Search | ${ctx.config.name}`, description: 'Search new raises, markets, places, rounds and investors.', index: false,
    body: `<h1>Search</h1><label class="narrow" for="search">Company, market, place or investor</label><input id="search" type="search" autocomplete="off"><div id="found" aria-live="polite"><p class="note">Try "robotics", "Berlin" or "series a".</p></div><noscript><p>Search needs JavaScript. You can also open the <a href="${ctx.to('raises')}">list of raises</a> or the <a href="${ctx.to('markets')}">markets</a>.</p></noscript>`,
  };
}

export const missing = (ctx) => ({ title: `Page not found | ${ctx.config.name}`, description: 'The page you asked for does not exist. Start from the list of new raises.', index: false, body: `<h1>This page does not exist</h1><p class="lead">The link may be old. These pages are the ones people use most:</p><ul><li><a href="${ctx.to('raises')}">New raises</a></li><li><a href="${ctx.to('markets')}">Markets</a></li><li><a href="${ctx.to('rounds')}">Round sizes</a></li><li><a href="${ctx.to('search')}">Search</a></li></ul>` });

/** What the search box looks through: [name, kind, page, note]. Names only, so that the file stays small. */
export function searchIndex(d, records, guides, tag) {
  return [
    ...records.map((r) => [brand(r.name), 'Raise', `raises/${r.slug}`, `${usd(r.raised)}, ${day(r.date)}`, words(r)]),
    ...d.markets.map((m) => [marketName(m.name), 'Market', `markets/${slugOf(marketName(m.name))}`, plural(m.count, 'raise'), m.name.toLowerCase()]),
    ...d.places.map((p) => [p.name, 'Place', `places/${p.slug}`, plural(p.count, 'raise'), (p.inside ?? '').toLowerCase()]),
    ...d.rounds.map((r) => [r.name, 'Round', `rounds/${r.slug}`, `Middle ${usd(r.median)}`, 'round size average']),
    ...guides.map((g) => [g.name, 'Guide', `guides/${g.slug}`, '', '']),
    ['Round size checker', 'Tool', 'round-size-checker', '', 'calculator compare'], ['Not in the news', 'List', 'not-announced', '', 'quiet stealth unannounced'], [`Startup funding in ${d.to.slice(0, 4)}`, 'Report', `reports/startup-funding-${d.to.slice(0, 4)}`, '', 'statistics'], ['Pricing', 'Page', 'pricing', '', 'plans cost'],
    ...d.investors.map((i) => [i.name, 'Investor', i.url ? tag(i.url, 'search') : 'investors', `${plural(i.count, 'raise')} in ${d.to.slice(0, 4)}`, i.markets.map(inline).join(' ').toLowerCase()]),
  ];
}

// Pages made from store/filings.jsonl: the home page, the lists of new raises and one page per raise.
import { trail } from './insight-pages.js';
import { announcedTable, bars, brand, columns, crumbs, day, esc, facts, industry, investorsTable, list, listTabs, monthName, num, offer, pct, plural, raisesTable, ranges, shortPlace, signup, stamp, track, trackKey, usState, usd } from './parts.js';
import { USES } from './use-pages.js';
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
function filters(records, { announced = false } = {}) {
  const places = [...new Set(records.map((r) => (announced ? r.area : usState(r.region))))].filter(Boolean).sort();
  return `<form id="filters" class="filters${announced ? ' three' : ''}" hidden><div class="grow"><label for="q">Company, market or city</label><input id="q" type="search" autocomplete="off"></div><div><label for="region">State or country</label><select id="region"><option value="">All</option>${places.map((p) => `<option>${esc(p)}</option>`).join('')}</select></div><div><label for="min">Raised at least</label><select id="min"><option value="0">Any amount</option><option value="1000000">$1M</option><option value="5000000">$5M</option><option value="10000000">$10M</option><option value="50000000">$50M</option></select></div><div${announced ? ' hidden' : ''}><label for="told">Announced?</label><select id="told"><option value="">Either</option><option value="0">Not found</option><option value="1">Announced</option></select></div><div><label for="sort">Sort by</label><select id="sort"><option value="date">Newest</option><option value="raised">Largest</option></select></div><div class="grow tools"><label class="tick"><input type="checkbox" id="mine"> Saved only</label><button type="button" class="text" id="clear" hidden>Clear filters</button><button type="button" class="text" id="share">Copy link to this view</button></div></form><p id="count" class="note" role="status"></p>`;
}
const listOf = (ctx, records, announced = false) => `${filters(records, { announced })}${announced ? announcedTable(ctx, records, { id: 'raises' }) : `${trackKey}${raisesTable(ctx, records, { id: 'raises' })}`}<p id="none" hidden>No raise matches. Clear a filter or try a shorter word.</p><p><button id="more" type="button" class="quiet" hidden>Show 100 more</button></p>`;
const FILED = 'The date is the day the filing appeared on the SEC\'s list. The company says how much it has raised so far, and that can be part of a larger round.';

export function home(ctx, d, records, told) {
  const Y = d.to.slice(0, 4), find = finder(d), recent = records.slice(0, 6), hidden = quiet(records), Q = (text) => `<a href="${ctx.to('search')}?q=${encodeURIComponent(text)}">${text}</a>`, up = d.changes.filter((c) => c.shareNow > c.shareThen).slice(0, 2), city = d.places.filter((p) => p.kind === 'city')[0];
  const one = hidden.filter((r) => r.firstSale && r.about).sort((a, b) => b.raised - a.raised)[0], now = [...d.investors].sort((a, b) => b.last90 - a.last90).slice(0, 6);
  return {
    title: `${ctx.config.name}: startups that just raised money, from SEC filings`, wide: true,
    description: 'See which startups raised money before the news does. New SEC filings every day, checked against announcements, with round sizes and active investors by market.',
    body: `<section class="hero"><div class="wrap"><div>
<h1>See which startups raised, before the news does.</h1>
<p class="lead">We read new filings at the SEC, the US regulator, every night. You see who raised money, how much, and whether we found an announcement.</p>
<form class="big" action="${ctx.to('search')}" role="search"><label class="sr" for="hero-find">Search companies, markets, places and investors</label><input id="hero-find" name="q" type="search" placeholder="Company, market or city" autocomplete="off"><button>Search</button></form>
<p class="try">Try ${Q('Robotics')}, ${Q('London')} or ${Q('Sequoia')}</p></div>
${one ? `<a class="story" href="${ctx.to(`raises/${one.slug}`)}"><strong>${esc(brand(one.name))}</strong><span>${esc(one.about)}</span><ol><li><b>${day(one.firstSale)}</b>First money in</li><li><b>${day(one.date)}</b>${usd(one.raised)} filed with the SEC</li><li><b>No announcement found</b>Not in the places we check</li></ol></a>` : ''}
</div></section>
<section class="strip" aria-label="In numbers"><div class="wrap"><dl><div><dt>Raises filed ${dates(records)}</dt><dd>${num(records.length)}</dd></div><div><dt>No announcement found</dt><dd>${num(hidden.length)}</dd></div>${told ? `<div><dt>Raises announced since ${day(told.from).replace(/, \d{4}$/, '')}</dt><dd>${num(told.announced.length)}</dd></div>` : ''}<div><dt>Raises behind our ${Y} numbers</dt><dd>${num(d.all.count)}</dd></div></dl></div></section>
<div class="wrap">
<section aria-labelledby="latest"><div class="head"><h2 id="latest">Newest filings</h2><a href="${ctx.to('raises')}">See all ${num(records.length)}</a></div>${trackKey}
${raisesTable(ctx, recent)}</section>
${told ? `<section aria-labelledby="told"><div class="head"><h2 id="told">Just announced</h2><a href="${ctx.to('announced')}">See all ${num(told.announced.length)}</a></div>
${announcedTable(ctx, told.announced.filter((r) => r.amount && r.investors.length).slice(0, 5))}</section>` : ''}
</div>
<section class="band" aria-labelledby="year"><div class="wrap"><h2 id="year">Startup funding in ${Y}</h2><p class="lead">${up.length ? `${esc(list(up.map((c) => marketName(c.name))))} took a bigger share during the year.` : ''} ${esc(city.name)} had more raises than any other city.</p>
<div class="two"><section aria-labelledby="h-sizes"><h3 id="h-sizes">How big is a normal round?</h3>${ranges(ctx, d.rounds)}<p class="note">The mark is the middle round. The bar holds half of all rounds. <a href="${ctx.to('round-size-checker')}">Compare your own round</a></p></section>
<section aria-labelledby="h-months"><h3 id="h-months">Raises per month</h3>${columns(d.months, d.all.months, `Raises announced per month: ${d.months.map((m, i) => `${monthName(m)} ${d.all.months[i]}`).join(', ')}`)}<p class="note">${monthName(d.months.at(-1)).split(' ')[0]} runs to ${day(d.to)}. <a href="${ctx.to(`reports/startup-funding-${Y}`)}">Read the ${Y} report</a></p></section></div>
<div class="two"><section aria-labelledby="h-inv"><h3 id="h-inv">Who is investing now?</h3>${investorsTable(ctx, now, { recent: true })}<p><a href="${ctx.to('investors')}">See ${d.investors.length} investors</a></p></section>
<section aria-labelledby="mk"><h3 id="mk">Biggest markets</h3>${bars(ctx, d.markets.slice(0, 7).map((m) => ({ name: marketName(m.name), count: m.count, path: find.market(m.name) })))}<p><a href="${ctx.to('markets')}">Compare ${d.markets.length} markets</a></p></section></div></div></section>
<div class="wrap">
<section class="use" aria-labelledby="use"><h2 id="use">What people do with this</h2><dl>
<div><dt>Sell or recruit</dt><dd>Reach a startup while the money is new. Start with raises that have no announcement yet. <a href="${ctx.to('not-announced')}">See who is quiet</a></dd></div>
<div><dt>Raise a round</dt><dd>See which investors backed startups like yours this year. <a href="${esc(ctx.tag('https://vclistnetwork.com/find-my-investors/', 'home'))}">Find my investors</a> on VCListNetwork.</dd></div>
<div><dt>Write or research</dt><dd>Use the round sizes and market numbers, with a link to the source. <a href="${ctx.to('rounds')}">See round sizes</a></dd></div></dl></section>
<section class="how" aria-labelledby="how"><h2 id="how">Where this comes from</h2><ol><li><b>The filing.</b> A company that raises money privately in the US usually has 15 days to report it to the SEC on a form called Form D. <a href="${ctx.to('guides/what-is-sec-form-d')}">How to read one</a></li><li><b>The check.</b> We leave out investment funds, property and listed companies. Then we look for the company's website and an announcement.</li><li><b>The proof.</b> Every new filing links to the original, so you can check it yourself. When something is not stated, we say so. <a href="${ctx.to('about')}">How we check</a></li></ol></section>
${signup(ctx)}
${offer(ctx)}
</div>`,
  };
}

export function announcedPage(ctx, told, counts) {
  const list = told.announced, sum = list.reduce((n, r) => n + (r.usd ?? 0), 0);
  return {
    title: `Startup funding announcements this month, with investors | ${ctx.config.name}`, description: `${plural(list.length, 'startup raise')} announced ${day(told.from)} to ${day(told.to)}: amount, round, investors and place. Filter by market, country or size.`,
    data: [trail(ctx, [['Home', ''], ['Announced', 'announced']])],
    body: `${crumbs(ctx, [['Home', ''], ['New raises', 'raises'], ['Announced']])}
<h1>Startups that announced a raise</h1>
<p class="lead">${plural(list.length, 'raise')} worth about ${usd(sum)}, announced ${day(told.from)} to ${day(told.to)}, with the investors who were named.</p>
${listTabs(ctx, 'announced', counts)}
${listOf(ctx, list, true)}
<p class="note">Collected for ProjectStartups, where each name opens a full profile with a link to the announcement. For the whole year, <a href="${esc(ctx.tag('https://projectstartups.com/pages/', 'announced'))}">browse its lists by market, place and round</a>.</p>
${signup(ctx)}
${offer(ctx)}`,
  };
}

export function raisesPage(ctx, records, coverage, months, counts) {
  return {
    title: `Startups that just raised money: new SEC filings | ${ctx.config.name}`, description: `Startups funded this month, from their SEC filings: company, amount, city and the day the first money came in. Updated daily, each with a link to the proof.`,
    data: [trail(ctx, [['Home', ''], ['New raises', 'raises']])],
    body: `${crumbs(ctx, [['Home', ''], ['New raises']])}
<h1>Startups that just raised money</h1>
<p class="lead">${plural(records.length, 'raise')} worth ${usd(total(records))}, filed ${dates(records)}.</p>
${listTabs(ctx, 'raises', counts)}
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

export function quietPage(ctx, records, counts) {
  const hidden = quiet(records), share = hidden.length / records.length;
  return {
    title: `Startups that raised money without an announcement | ${ctx.config.name}`, description: `${plural(hidden.length, 'startup')} told the SEC about a raise, and we found no announcement. See who they are, how much they raised and what they do.`,
    data: [trail(ctx, [['Home', ''], ['No announcement found', 'not-announced']])],
    body: `${crumbs(ctx, [['Home', ''], ['New raises', 'raises'], ['No announcement found']])}
<h1>They raised money, and it isn't in the news</h1>
<p class="lead">${num(hidden.length)} of our newest ${num(records.length)} raises (${pct(share)}) are in an SEC filing, but we found no announcement.</p>
<p>That can mean the news is still to come, or that the company prefers to stay quiet. If you write to one of them, write about what you offer and don't mention the money. They may not have told anyone. <a href="${ctx.to('guides/how-to-contact-a-startup-that-just-raised')}">How to write to them</a></p>
${listTabs(ctx, 'not-announced', counts)}
${listOf(ctx, hidden)}
<p class="note">We search news sites and press releases for a week after each filing. An announcement can still be missed, or come later.</p>
${signup(ctx)}
${offer(ctx)}`,
  };
}

export function raisePage(ctx, d, r, records, told) {
  const name = brand(r.name), find = finder(d), Y = d.to.slice(0, 4), a = d.all, offered = Number(r.offered) || 0, open = offered > r.raised * 1.02 ? offered - r.raised : 0, first = r.firstSale ? day(r.firstSale) : '', markets = (r.markets ?? []).filter((m) => find.market(m)).slice(0, 4), nearest = markets.length ? [] : [find.sec(r.industry)].filter(Boolean), places = find.address(r.place);
  const size = r.raised >= a.high ? `in the top quarter of the raises announced in ${Y}` : r.raised >= a.median ? `more than the middle raise of ${Y}, which was ${usd(a.median)}` : r.raised >= a.low ? `less than the middle raise of ${Y}, which was ${usd(a.median)}` : `in the smallest quarter of the raises announced in ${Y}`;
  const near = records.filter((x) => x !== r && brand(x.name) !== name).map((x) => ({ x, score: (x.markets ?? []).filter((m) => r.markets?.includes(m)).length * 2 + (x.region === r.region ? 1 : 0) })).filter((n) => n.score).sort((p, q) => q.score - p.score || q.x.raised - p.x.raised).slice(0, 5).map((n) => n.x);
  const top = markets.length ? d.markets.find((m) => m.name === markets[0]) : null, peers = (told?.announced ?? []).filter((x) => x.markets.includes(markets[0]) && x.amount && x.investors.length).slice(0, 4);
  const story = `${esc(r.name)} told the SEC that it has raised ${usd(r.raised)}${offered ? (open ? `, out of ${usd(offered)} it wants to raise` : ', the full amount it set out to raise') : ''}. ${first ? `The first money came in on ${first}. ` : ''}The filing appeared on ${day(r.date)}.`;
  const back = `mailto:${ctx.config.email}?subject=${encodeURIComponent(`${name} on ${ctx.config.name}`)}&body=${encodeURIComponent(`${ctx.url}\n\nWhat should change, or a link to the announcement:\n`)}`;
  return {
    title: `${name} raised ${usd(r.raised)}${r.round ? ` (${r.round})` : ''}: what the filing says | ${ctx.config.name}`, description: `${name}, ${shortPlace(r)}, reported raising ${usd(r.raised)} to the SEC on ${day(r.date)}.${r.about ? ` ${r.about}` : ''}`.slice(0, 200),
    data: [trail(ctx, [['Home', ''], ['New raises', 'raises'], [name, ctx.path]]), { '@type': 'WebPage', name: `${name} raised ${usd(r.raised)}`, url: ctx.url, datePublished: r.date, about: { '@type': 'Organization', name, ...(r.website && { url: r.website }) } }],
    body: `${crumbs(ctx, [['Home', ''], ['New raises', 'raises'], [name]])}
<h1>${esc(name)} raised ${usd(r.raised)}</h1>
<p class="status">${stamp(r)}</p>
${r.about ? `<p class="lead">${esc(r.about)}</p>` : ''}
<div class="file"><p>${story}</p>
<div class="path">${track(ctx, r)}</div>
${facts([['Raised so far', usd(r.raised), `$${num(r.raised)}`], open && ['Still open', usd(open)], first && ['First money in', first], ['Filed', day(r.date)], ['Based in', shortPlace(r)], r.round && ['Round', r.round]])}
<p>${[`<a class="button" href="${esc(r.url)}">Read the filing</a>`, r.website && `<a href="${esc(r.website)}" rel="noopener nofollow">${esc(r.website.replace(/^https?:\/\/(www\.)?|\/$/g, ''))}</a>`].filter(Boolean).join(' ')}</p></div>
<section aria-labelledby="news"><h2 id="news">Was it announced?</h2>${r.announcement ? `<p><span class="stamp told">Announced</span> ${r.announcedOn ? `Yes. <a href="${esc(r.announcement)}" rel="noopener">${esc(name)} announced a raise</a> on ${day(r.announcedOn)}. The amounts can differ, because a filing often covers only a part.` : `Yes. <a href="${esc(r.announcement)}" rel="noopener">The announcement</a> agrees with the filing.`}${r.investors ? ` It names ${esc(r.investors)}.` : ''}</p>` : `<p><span class="stamp">No announcement found</span> ${r.earlier ? `<a href="${esc(r.earlier.url)}" rel="noopener">An earlier raise</a> was announced on ${day(r.earlier.date)}. ` : ''}${r.looked ? `We last looked on ${day(r.looked)} and found no announcement.` : 'We found no announcement.'} The company may not have told anyone, so don't open an email with "congratulations on the raise".</p>`}</section>
<section aria-labelledby="size"><h2 id="size">Is that a lot?</h2><p>${usd(r.raised)} is ${size}. <a href="${ctx.to('rounds')}">Typical sizes for every round</a></p></section>
${top?.investors.length > 2 ? `<section aria-labelledby="who"><h2 id="who">Who invests in ${esc(inline(marketName(top.name)))}?</h2><p>The filing doesn't name the investors. These took part in the most ${esc(inline(marketName(top.name)))} raises in ${Y}.</p>${investorsTable(ctx, top.investors.slice(0, 5))}</section>` : ''}
${peers.length ? `<section aria-labelledby="peers"><h2 id="peers">Announced lately in ${esc(inline(marketName(markets[0])))}</h2>${announcedTable(ctx, peers)}</section>` : ''}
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
export function searchIndex(d, records, guides, tag, told, page = () => '') {
  return [
    ...records.map((r) => [brand(r.name), 'Raise', `raises/${r.slug}`, `${usd(r.raised)}, ${day(r.date)}`, words(r)]),
    ...(told?.announced ?? []).map((r) => [r.name, 'Announced', tag(r.url, 'search'), day(r.date), r.markets.map(marketName).join(' ').toLowerCase()]),
    ...d.markets.map((m) => [marketName(m.name), 'Market', `markets/${slugOf(marketName(m.name))}`, plural(m.count, 'raise'), m.name.toLowerCase()]),
    ...d.places.map((p) => [p.name, 'Place', `places/${p.slug}`, plural(p.count, 'raise'), (p.inside ?? '').toLowerCase()]),
    ...d.rounds.map((r) => [r.name, 'Round', `rounds/${r.slug}`, `Middle ${usd(r.median)}`, 'round size average']),
    ...guides.map((g) => [g.name, 'Guide', `guides/${g.slug}`, '', '']),
    ['Round size checker', 'Tool', 'round-size-checker', '', 'calculator compare'], ['Funded this week', 'List', 'this-week', '', 'new latest weekly'], ...USES.map((u) => [u.name, 'Page', `for/${u.slug}`, '', 'sales leads']), ['Not announced', 'List', 'not-announced', '', 'quiet stealth unannounced'], [`Startup funding in ${d.to.slice(0, 4)}`, 'Report', `reports/startup-funding-${d.to.slice(0, 4)}`, '', 'statistics'], ['Announced raises', 'List', 'announced', '', 'news press'], ['Pricing', 'Page', 'pricing', '', 'plans cost'],
    ...d.investors.map((i) => [i.name, 'Investor', page(i.url) || (i.url ? tag(i.url, 'search') : 'investors'), `${plural(i.count, 'raise')} in ${d.to.slice(0, 4)}`, i.markets.map(inline).join(' ').toLowerCase()]),
  ];
}

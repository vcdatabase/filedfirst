import { inline, marketName } from './words.js';
// The pieces every page is made of. All text goes through esc(), because names come from filings and announcements.
const MONTHS = 'January February March April May June July August September October November December'.split(' ');
export const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
export const day = (date) => (date ? `${MONTHS[date.slice(5, 7) - 1].slice(0, 3)} ${Number(date.slice(8))}, ${date.slice(0, 4)}` : '');
const short = (date) => day(date).replace(/, \d{4}$/, '');
export const monthName = (month) => `${MONTHS[month.slice(5, 7) - 1]} ${month.slice(0, 4)}`;
export const num = (n) => Number(n).toLocaleString('en-US');
export const plural = (n, word, many = `${word}s`) => `${num(n)} ${n === 1 ? word : many}`;
export const usd = (value) => { if (value === null || value === undefined) return ''; const [size, unit] = value >= 999.5e6 ? [1e9, 'B'] : value >= 999_500 ? [1e6, 'M'] : value >= 1000 ? [1e3, 'K'] : [1, '']; const n = value / size; return `$${n >= 100 || size < 1e6 ? Math.round(n) : Number(n.toFixed(1))}${unit}`; };
export const pct = (share) => `${share >= 0.1 ? Math.round(share * 100) : Number((share * 100).toFixed(1))}%`;
export const list = (names) => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`);
export const usState = (name) => name.toLowerCase().replace(/(^|[\s(])(\p{L})/gu, (_, before, c) => before + c.toUpperCase()).replace(/ Of /g, ' of ');
export const industry = (name) => name.replace(/^Other (Technology|Health Care|Energy)$/, '$1');
const calm = (name) => (name === name.toUpperCase() && /\p{L}{5}/u.test(name) ? name.toLowerCase().replace(/(^|[^\p{L}\p{N}'’])(\p{L})/gu, (_, before, c) => before + c.toUpperCase()) : name);
/** "CodeRabbit Inc." is the legal name. People know it as CodeRabbit. "EQUIDEFI LTD." becomes Equidefi. */
export const brand = (name) => calm(name.replace(/,?\s+(?:Inc|LLC|L\.L\.C|Corp|Corporation|Ltd|Limited|Co|PBC|P\.B\.C|Incorporated)\.?$/i, '').replace(/,$/, ''));
export const shortPlace = (r) => r.place.replace(/, United States$/, '');

export const crumbs = (ctx, trail) => `<nav class="crumbs" aria-label="Breadcrumb"><ol>${trail.map(([text, path], i) => `<li>${path === undefined || i === trail.length - 1 ? `<span aria-current="page">${esc(text)}</span>` : `<a href="${ctx.to(path)}">${esc(text)}</a>`}</li>`).join('')}</ol></nav>`;

/** A small note that opens when someone points at a mark, taps it or reaches it with the keyboard. The page says the same in words. */
export const tip = (title, text) => ` data-tip="${esc(title)}" data-more="${esc(text)}"`;
const gap = (from, to) => Math.max(0, Math.round((Date.parse(to) - Date.parse(from)) / 864e5));
const DAYS = 'Sunday Monday Tuesday Wednesday Thursday Friday Saturday'.split(' ');
const weekday = (date) => DAYS[new Date(`${date}T12:00:00Z`).getUTCDay()];

/** Was it announced? This is what nobody else shows, so it is always in the same place. */
export const stamp = (r) => (r.announcement ? `<span class="stamp told"${tip('Announced', r.announcedOn ? `The company announced it on ${day(r.announcedOn)}.` : 'We found the announcement. The page of this raise links to it.')}>Announced</span>`
  : `<span class="stamp"${tip('No announcement found', `We looked in news sites and press releases${r.looked ? `, last on ${day(r.looked)}` : ''}. One can still be missed, or come later.`)}>No announcement found</span>`);

const WEEKS = 6;
/** When the money came in, when it was filed, and how long it has been quiet: one line per raise, all on the same six weeks. */
export function track(ctx, r) {
  const to = ctx.config.today, end = Date.parse(to), start = end - WEEKS * 7 * 864e5, at = (date) => Math.min(100, Math.max(0, ((Date.parse(date) - start) / (end - start)) * 100)).toFixed(1);
  const first = r.firstSale && r.firstSale <= r.date ? r.firstSale : '', early = first && Date.parse(first) < start, filed = at(r.date);
  const took = first ? gap(first, r.date) : 0, since = gap(r.date, to), name = brand(r.name);
  const began = first && tip(`First money in: ${day(first)}`, `${weekday(first)}. ${name} received the first payment from an investor${early ? `. That is before the six weeks shown here` : ''}.`);
  const between = first && tip(took ? plural(took, 'day') : 'The same day', took > 15 ? 'From the first money to the filing. Companies usually have 15 days.' : 'From the first money to the filing.');
  const showed = tip(`Filed: ${day(r.date)}`, `${weekday(r.date)}. ${name} told the SEC that it has raised ${usd(r.raised)}${Number(r.offered) > r.raised * 1.02 ? ` of ${usd(Number(r.offered))}` : ''}.`);
  const silent = tip(since ? `${plural(since, 'day')} without an announcement` : 'Filed today', `Counted from the filing to ${day(to)}.`);
  return `<span class="track" aria-hidden="true">${first ? `<i${between} style="left:${at(first)}%;right:${(100 - filed).toFixed(1)}%"></i>${early ? `<b class="in before"${began} style="left:0"></b>` : `<b class="in"${began} style="left:${at(first)}%"></b>`}` : ''}${r.announcement ? '' : `<u${silent} style="left:${filed}%"></u>`}<b${showed} style="left:${filed}%"></b></span><span class="when">${first ? `Money in ${short(first)}, filed` : 'Filed'} ${short(r.date)}</span>`;
}
export const trackKey = '<p class="key note"><span><b class="in"></b> First money in</span><span><b></b> Filed with the SEC</span><span><u></u> No announcement found since</span><span class="hint">Point at a dot or a line for details</span></p>';
const opener = (name) => `<button type="button" class="open" aria-expanded="false" aria-label="Quick look at ${esc(name)}" hidden><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg></button>`;
const star = (id, name) => `<button type="button" class="star" data-star="${esc(id)}" aria-label="Save ${esc(name)}" aria-pressed="false" hidden><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M6 3h12v18l-6-4.5L6 21z"/></svg></button>`;

export function raisesTable(ctx, raises, { id = '', limit = 0 } = {}) {
  return `<div class="sheet"><table class="raises"${id && ` id="${id}"`}${limit ? ` data-limit="${limit}"` : ''}><thead><tr><th scope="col" data-by="name">Company</th><th scope="col" class="n" data-by="raised">Raised</th><th scope="col" class="wide" data-by="place">Place</th><th scope="col" class="wide" data-by="date">Last six weeks</th><th scope="col">Announced?</th></tr></thead><tbody>
${raises.map((r) => `<tr data-id="${esc(r.id)}" data-raised="${r.raised}" data-date="${r.date}" data-told="${r.announcement ? 1 : 0}" data-region="${esc(usState(r.region))}" data-place="${esc(shortPlace(r))}" data-markets="${esc((r.shown ?? []).join('|'))}" data-look="${esc(JSON.stringify({ filing: r.url, site: r.website || '', wanted: Number(r.offered) || 0, first: day(r.firstSale), filed: day(r.date), industry: (r.shown ?? []).join(', ') || industry(r.industry) }))}" data-words="${esc(r.words)}"><th scope="row"><a href="${ctx.to(`raises/${r.slug}`)}">${esc(brand(r.name))}</a><span>${esc(r.about || industry(r.industry))}</span><small>${esc(shortPlace(r))}, filed ${short(r.date)}</small></th><td class="n"><b>${usd(r.raised)}</b></td><td class="wide">${esc(shortPlace(r))}</td><td class="wide">${track(ctx, r)}</td><td>${stamp(r)}${id ? star(r.id, brand(r.name)) : ''}${opener(brand(r.name))}</td></tr>`).join('\n')}
</tbody></table></div>`;
}

/** Raises that were announced, from ProjectStartups. The name opens the full profile there. */
export function announcedTable(ctx, items, { id = '' } = {}) {
  return `<div class="sheet"><table class="raises told"${id && ` id="${id}"`}><thead><tr><th scope="col" data-by="name">Company</th><th scope="col" class="n" data-by="raised">Raised</th><th scope="col" class="wide">Investors</th><th scope="col" class="wide" data-by="place">Place</th><th scope="col" data-by="date">Announced</th></tr></thead><tbody>
${items.map((r) => `<tr data-id="${esc(r.url)}" data-raised="${r.usd ?? 0}" data-date="${r.date}" data-told="1" data-region="${esc(r.area)}" data-place="${esc(r.place)}" data-markets="${esc(r.markets.map(marketName).join('|'))}" data-words="${esc(r.markets.join(' '))}"><th scope="row"><a class="out"${tip(r.name, 'Opens the full profile on ProjectStartups, with a link to the announcement.')} href="${esc(ctx.tag(r.url, 'announced'))}">${esc(r.name)}</a><span>${esc(r.about)}</span><small>${esc(r.place.replace(/, United States$/, ''))}</small></th><td class="n"><b>${esc(r.amount || 'Not stated')}</b>${r.usd && !/^\$/.test(r.amount) ? `<small>about ${usd(r.usd)}</small>` : ''}${r.round ? `<small>${esc(r.round)}</small>` : ''}</td><td class="wide">${r.investors.length ? `${esc(r.investors.join(', '))}${r.more ? ` and ${r.more} more` : ''}` : 'Not named'}</td><td class="wide">${esc(r.place.replace(/, United States$/, ''))}</td><td>${short(r.date)}${id ? star(r.url, r.name) : ''}</td></tr>`).join('\n')}
</tbody></table></div>`;
}

/** The three lists of raises, one press apart. */
export const listTabs = (ctx, here, counts) => `<nav class="tabs" aria-label="Lists of raises">${[['raises', 'New filings'], ['not-announced', 'Not announced'], ['announced', 'Announced']].map(([path, text]) => `<a href="${ctx.to(path)}"${path === here ? ' aria-current="page"' : ''}>${text} <span>${num(counts[path])}</span></a>`).join('')}</nav>`;

/** Where half of the raises are, for each round, on one scale. */
export function ranges(ctx, rounds) {
  const list = rounds.filter((r) => r.low), from = Math.log(Math.min(...list.map((r) => r.low))), to = Math.log(Math.max(...list.map((r) => r.high))), at = (v) => (((Math.log(v) - from) / (to - from)) * 100).toFixed(1);
  return `<ul class="ranges">${list.map((r) => `<li${tip(`${r.name}: ${usd(r.median)} in the middle`, `Half of ${plural(r.stated ?? r.count, "round")} with a stated amount were between ${usd(r.low)} and ${usd(r.high)}. A quarter were smaller and a quarter larger.`)}><a href="${ctx.to(`rounds/${r.slug}`)}">${esc(r.name)}</a><i aria-hidden="true"><u style="left:${at(r.low)}%;right:${(100 - at(r.high)).toFixed(1)}%"></u><b style="left:${at(r.median)}%"></b></i><span><b>${usd(r.median)}</b> <small>${usd(r.low)} to ${usd(r.high)}</small></span></li>`).join('')}</ul>`;
}

const change = (values, i, months) => { if (!i || !values[i - 1]) return 'The first month we counted.'; const by = Math.round((values[i] / values[i - 1] - 1) * 100), last = i === values.length - 1 ? ' The newest month may not be complete.' : ''; return `${by ? `${Math.abs(by)}% ${by > 0 ? 'more' : 'fewer'} than` : 'As many as'} in ${monthName(months[i - 1]).split(' ')[0]}.${last}`; };
/** Columns per month. Every number is printed, so nobody has to read it off an axis. */
export function columns(months, values, label) {
  const most = Math.max(...values, 1);
  return `<figure class="columns" role="img" aria-label="${esc(label)}">${months.map((m, i) => `<div${tip(`${monthName(m)}: ${plural(values[i], 'raise')}`, change(values, i, months))}><b>${num(values[i])}</b><i style="--v:${(values[i] / most).toFixed(3)}"></i><span>${MONTHS[m.slice(5, 7) - 1].slice(0, 3)}</span></div>`).join('')}</figure>`;
}

/** Named bars: [{ name, count, note, path or url }] */
export function bars(ctx, items, { unit = 'raise' } = {}) {
  const most = Math.max(...items.map((i) => i.count), 1);
  return `<ul class="bars">${items.map((i) => `<li${i.tip ? tip(...i.tip) : ''}><span>${i.path ? `<a href="${ctx.to(i.path)}">${esc(i.name)}</a>` : i.url ? `<a href="${esc(i.url)}">${esc(i.name)}</a>` : esc(i.name)}</span><i><u style="width:${Math.max(1, Math.round((i.count / most) * 100))}%"></u></i><b>${plural(i.count, unit)}</b>${i.note ? `<small>${esc(i.note)}</small>` : ''}</li>`).join('')}</ul>`;
}

export const facts = (items) => `<dl class="facts">${items.filter(Boolean).map(([label, value, note]) => `<div><dt>${esc(label)}</dt><dd>${esc(value)}${note ? `<small>${esc(note)}</small>` : ''}</dd></div>`).join('')}</dl>`;

export const roundsTable = (rounds) => `<div class="sheet"><table><thead><tr><th scope="col">Round</th><th scope="col" class="n wide">Raises</th><th scope="col" class="n">Middle raise</th><th scope="col" class="n">Usual range</th></tr></thead><tbody>${rounds.map((r) => `<tr><th scope="row">${esc(r.name)}<small>${plural(r.count, 'raise')}</small></th><td class="n wide">${num(r.count)}</td><td class="n"><b>${r.median ? usd(r.median) : 'Too few'}</b></td><td class="n">${r.low ? `${usd(r.low)} to ${usd(r.high)}` : 'Too few'}</td></tr>`).join('')}</tbody></table></div>`;

export const investorsTable = (ctx, investors, { detail = false, recent = false } = {}) => `<div class="sheet"><table><thead><tr><th scope="col">Investor</th><th scope="col" class="n">${recent ? 'Raises in 90 days' : 'Raises'}</th>${detail && !recent ? '<th scope="col" class="n">Last 90 days</th>' : ''}${detail ? '<th scope="col" class="wide">Mostly in</th>' : ''}<th scope="col" class="wide">Latest</th></tr></thead><tbody>${investors.map((i) => `<tr><th scope="row">${ctx.investor?.(i.url) ? `<a href="${ctx.to(ctx.investor(i.url))}">${esc(i.name)}</a>` : i.url ? `<a href="${esc(ctx.tag(i.url, 'investor'))}">${esc(i.name)}</a>` : esc(i.name)}<small>${detail ? `${esc(i.markets.join(', '))}. ` : ''}Latest: ${short(i.last)}</small></th><td class="n"><b>${num(recent ? i.last90 : i.count)}</b></td>${detail && !recent ? `<td class="n">${num(i.last90)}</td>` : ''}${detail ? `<td class="wide">${esc(i.markets.join(', '))}</td>` : ''}<td class="wide">${day(i.last)}</td></tr>`).join('')}</tbody></table></div>`;

export const biggestTable = (ctx, items) => `<div class="sheet"><table><thead><tr><th scope="col">Company</th><th scope="col" class="n">Raised</th><th scope="col" class="wide">Round</th><th scope="col" class="wide">Announced</th></tr></thead><tbody>${items.map((r) => `<tr><th scope="row">${r.url ? `<a href="${esc(ctx.tag(r.url, 'profile'))}">${esc(r.name)}</a>` : esc(r.name)}<span>${esc(r.place)}</span><small>${esc([r.round, short(r.date)].filter(Boolean).join(', '))}</small></th><td class="n"><b>${esc(/^\$/.test(r.amount) ? r.amount : `${r.amount}, about ${usd(r.usd)}`)}</b></td><td class="wide">${esc(r.round || 'Not stated')}</td><td class="wide">${day(r.date)}</td></tr>`).join('')}</tbody></table></div>`;

export const faq = (items) => `<section class="faq" aria-labelledby="faq"><h2 id="faq">Questions</h2>${items.map(([q, a]) => `<details><summary>${esc(q)}</summary><p>${a}</p></details>`).join('')}</section>`;
export const faqData = (items) => ({ '@type': 'FAQPage', mainEntity: items.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a.replace(/<[^>]+>/g, '') } })) });

export const signup = (ctx) => (ctx.config.kitFormId ? `<section class="signup" id="weekly" aria-labelledby="weekly-title"><div><h2 id="weekly-title">New raises by email, free</h2><p>A summary of who raised and what changed. From ${esc(ctx.config.owner)}, who also runs ProjectStartups.</p></div>
<form action="https://app.kit.com/forms/${esc(ctx.config.kitFormId)}/subscriptions" method="post"><label for="email">Your email address</label><div><input id="email" name="email_address" type="email" autocomplete="email" required><button>Send it to me</button></div><p>Unsubscribe in any email. <a href="${ctx.to('privacy')}">Privacy</a></p></form></section>` : '');

/** One offer at the end of a page, about the market the reader is looking at. */
export const offer = (ctx, market = '') => `<section class="offer" aria-labelledby="offer"><h2 id="offer">${market ? `${esc(market)} raises, every Monday` : 'Your market, every Monday'}</h2><p>The new ${market ? `${esc(market)} ` : ''}filings and announcements we find each week, with a link to the proof. ${esc(ctx.config.weeklyPrice)} for one market. Try it first: the next list is free.</p><p><a class="button" href="${ctx.to('pricing')}">See plans</a> <a href="${esc(ctx.sample(market))}">Ask for a free list</a></p></section>`;

// ---------- Cards: a few things worth opening next, each with the reason it is shown ----------
const cards = (items) => `<ul class="grid">${items.join('')}</ul>`;
const initials = (name) => name.replace(/[^\p{L}\p{N} ]/gu, '').split(' ').filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase();

/** Investors. why(i) says in a few words why each one is here. */
export const investorCards = (ctx, investors, why) => cards(investors.map((i) => {
  const own = ctx.investor?.(i.url), firm = ctx.firm?.(i.url), name = own ? `<a href="${ctx.to(own)}">${esc(i.name)}</a>` : i.url ? `<a class="out" href="${esc(ctx.tag(i.url, 'investor'))}">${esc(i.name)}</a>` : esc(i.name), stages = firm?.stages ?? [];
  return `<li><p class="who"><span class="mark" aria-hidden="true">${esc(initials(i.name))}</span><b>${name}</b></p><p class="big">${why(i)}</p>${firm?.about ? `<p class="clip">${esc(firm.about)}</p>` : ''}<p class="foot">${[stages.length && (stages.length > 2 ? `${stages[0]} to ${stages.at(-1)}` : stages.join(', ')), i.last && `Latest ${short(i.last)}`].filter(Boolean).map((x) => `<span>${esc(x)}</span>`).join('')}</p></li>`;
}));

export const raiseCards = (ctx, items) => cards(items.map(({ r, why }) => `<li><p class="who"><b><a href="${ctx.to(`raises/${r.slug}`)}">${esc(brand(r.name))}</a></b><strong>${usd(r.raised)}</strong></p><p class="clip">${esc(r.about || industry(r.industry))}</p><p class="why">${esc(why)}</p><p class="foot">${stamp(r)}<span>Filed ${short(r.date)}</span></p></li>`));

export const announcedCards = (ctx, items) => cards(items.map((r) => `<li><p class="who"><b><a class="out" href="${esc(ctx.tag(r.url, 'announced'))}">${esc(r.name)}</a></b><strong>${esc(r.amount || 'Not stated')}</strong></p><p class="clip">${esc(r.about)}</p>${r.investors.length ? `<p class="why">Backed by ${esc(list([...r.investors.slice(0, 2), ...(r.investors.length + r.more > 2 ? ['others'] : [])]))}</p>` : ''}<p class="foot">${[r.round, r.place.replace(/, United States$/, ''), short(r.date)].filter(Boolean).map((x) => `<span>${esc(x)}</span>`).join('')}</p></li>`));

export const marketCards = (ctx, items) => cards(items.map((m) => { const at = (name) => m.rounds.find((r) => r.name === name)?.median; return `<li><p class="who"><b><a href="${ctx.to(m.path)}">${esc(marketName(m.name))}</a></b><strong>${num(m.count)}</strong></p><p class="clip">${plural(m.count, `${inline(marketName(m.name))} raise`)} in ${ctx.year}. The middle one was ${usd(m.median)}.</p><p class="foot">${[['Seed', at('Seed')], ['Series A', at('Series A')]].filter(([, v]) => v).map(([n, v]) => `<span>${n} ${usd(v)}</span>`).join('')}</p></li>`; }));

/** Where one amount stands among others: the bar holds the middle half. */
export function place(value, { low, median, high }, label) {
  const from = Math.log(Math.min(low, value) / 1.7), to = Math.log(Math.max(high, value) * 1.7), at = (v) => `${(((Math.log(v) - from) / (to - from)) * 100).toFixed(1)}%`;
  return `<div class="scale" role="img" aria-label="${esc(`${label}: ${usd(value)}. Half of the others are between ${usd(low)} and ${usd(high)}, with ${usd(median)} in the middle.`)}"><i style="left:0;right:0"></i><i class="half" style="left:${at(low)};right:calc(100% - ${at(high)})"></i><b style="left:${at(low)}">${usd(low)}</b><b style="left:${at(median)}">${usd(median)}</b><b style="left:${at(high)}">${usd(high)}</b><em style="left:${at(value)}">${esc(label)}</em></div>`;
}

/** Every investor, with filters, sorting and a quick look at its newest deals. */
export function firmsTable(ctx, investors) {
  return `<div class="sheet"><table class="raises firms" id="firms"><thead><tr><th scope="col" data-by="name">Investor</th><th scope="col" class="n" data-by="count">Raises</th><th scope="col" class="n wide" data-by="last90">Last 90 days</th><th scope="col" class="wide" data-by="pace">Pace</th><th scope="col" class="wide">Mostly in</th><th scope="col" data-by="last">Latest</th></tr></thead><tbody>${investors.map((i) => {
    const own = ctx.investor?.(i.url), firm = ctx.firm?.(i.url), more = i.last90 - i.previous90, pace = more > 0 ? 'up' : more < 0 ? 'down' : 'same';
    const quick = firm && { about: firm.about ?? '', stages: firm.stages, offices: firm.offices.map((o) => o.replace(/ \([^)]+\)/, '')).slice(0, 4).join(', '), deals: firm.rounds.slice(0, 3).map((r) => [r.startup, r.amount || '', ctx.tag(r.url, 'investor_deal')]) };
    return `<tr data-count="${i.count}" data-last90="${i.last90}" data-pace="${more}" data-last="${i.last}" data-turn="${pace}" data-markets="${esc(i.markets.join('|'))}"${quick ? ` data-quick="${esc(JSON.stringify(quick))}"` : ''}><th scope="row">${own ? `<a href="${ctx.to(own)}">${esc(i.name)}</a>` : i.url ? `<a class="out" href="${esc(ctx.tag(i.url, 'investor'))}">${esc(i.name)}</a>` : esc(i.name)}<small>${esc(i.markets.join(', '))}</small></th><td class="n"><b>${num(i.count)}</b></td><td class="n wide">${num(i.last90)}</td><td class="wide"><span class="pace ${pace}"${tip(more ? `${Math.abs(more)} ${more > 0 ? 'more' : 'fewer'} than before` : 'The same as before', `${num(i.last90)} in the last 90 days, ${num(i.previous90)} in the 90 days before.`)}>${more > 0 ? `${more} more` : more < 0 ? `${-more} fewer` : 'Same'}</span></td><td class="wide">${esc(i.markets.join(', '))}</td><td>${short(i.last)}${quick ? opener(i.name) : ''}</td></tr>`;
  }).join('')}</tbody></table></div>`;
}

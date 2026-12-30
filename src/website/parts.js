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

/** Was it announced? This is what nobody else shows, so it is always in the same place. */
export const stamp = (r) => (r.announcement ? '<span class="stamp told">Announced</span>' : '<span class="stamp">Not in the news</span>');

export function raisesTable(ctx, raises, { id = '' } = {}) {
  return `<div class="sheet"><table class="raises"${id && ` id="${id}"`}><thead><tr><th scope="col">Company</th><th scope="col" class="n">Raised</th><th scope="col" class="wide">Place</th><th scope="col" class="wide">First money in</th><th scope="col" class="wide">Filed</th><th scope="col">In the news?</th></tr></thead><tbody>
${raises.map((r) => `<tr data-raised="${r.raised}" data-date="${r.date}" data-told="${r.announcement ? 1 : 0}" data-region="${esc(usState(r.region))}" data-words="${esc(r.words)}"><th scope="row"><a href="${ctx.to(`raises/${r.slug}`)}">${esc(brand(r.name))}</a><span>${esc(r.about || industry(r.industry))}</span><small>${esc(shortPlace(r))}, ${short(r.date)}</small></th><td class="n"><b>${usd(r.raised)}</b></td><td class="wide">${esc(shortPlace(r))}</td><td class="wide">${r.firstSale ? short(r.firstSale) : 'Not stated'}</td><td class="wide">${short(r.date)}</td><td>${stamp(r)}</td></tr>`).join('\n')}
</tbody></table></div>`;
}

/** Columns per month. Every number is printed, so nobody has to read it off an axis. */
export function columns(months, values, label) {
  const most = Math.max(...values, 1);
  return `<figure class="columns" role="img" aria-label="${esc(label)}">${months.map((m, i) => `<div><b>${num(values[i])}</b><i style="--v:${(values[i] / most).toFixed(3)}"></i><span>${MONTHS[m.slice(5, 7) - 1].slice(0, 3)}</span></div>`).join('')}</figure>`;
}

/** Named bars: [{ name, count, note, path or url }] */
export function bars(ctx, items, { unit = 'raise' } = {}) {
  const most = Math.max(...items.map((i) => i.count), 1);
  return `<ul class="bars">${items.map((i) => `<li><span>${i.path ? `<a href="${ctx.to(i.path)}">${esc(i.name)}</a>` : i.url ? `<a href="${esc(i.url)}">${esc(i.name)}</a>` : esc(i.name)}</span><i><u style="width:${Math.max(1, Math.round((i.count / most) * 100))}%"></u></i><b>${plural(i.count, unit)}</b>${i.note ? `<small>${esc(i.note)}</small>` : ''}</li>`).join('')}</ul>`;
}

export const facts = (items) => `<dl class="facts">${items.filter(Boolean).map(([label, value, note]) => `<div><dt>${esc(label)}</dt><dd>${esc(value)}${note ? `<small>${esc(note)}</small>` : ''}</dd></div>`).join('')}</dl>`;

export const roundsTable = (rounds) => `<div class="sheet"><table><thead><tr><th scope="col">Round</th><th scope="col" class="n wide">Raises</th><th scope="col" class="n">Middle raise</th><th scope="col" class="n">Usual range</th></tr></thead><tbody>${rounds.map((r) => `<tr><th scope="row">${esc(r.name)}<small>${plural(r.count, 'raise')}</small></th><td class="n wide">${num(r.count)}</td><td class="n"><b>${r.median ? usd(r.median) : 'Too few'}</b></td><td class="n">${r.low ? `${usd(r.low)} to ${usd(r.high)}` : 'Too few'}</td></tr>`).join('')}</tbody></table></div>`;

export const investorsTable = (ctx, investors, { detail = false } = {}) => `<div class="sheet"><table><thead><tr><th scope="col">Investor</th><th scope="col" class="n">Raises</th>${detail ? '<th scope="col" class="n">Last 90 days</th><th scope="col" class="wide">Mostly in</th>' : ''}<th scope="col" class="wide">Latest</th></tr></thead><tbody>${investors.map((i) => `<tr><th scope="row">${i.url ? `<a href="${esc(ctx.tag(i.url, 'investor'))}">${esc(i.name)}</a>` : esc(i.name)}<small>${detail ? `${esc(i.markets.join(', '))}. ` : ''}Latest: ${short(i.last)}</small></th><td class="n"><b>${num(i.count)}</b></td>${detail ? `<td class="n">${num(i.last90)}</td><td class="wide">${esc(i.markets.join(', '))}</td>` : ''}<td class="wide">${day(i.last)}</td></tr>`).join('')}</tbody></table></div>`;

export const biggestTable = (ctx, items) => `<div class="sheet"><table><thead><tr><th scope="col">Company</th><th scope="col" class="n">Raised</th><th scope="col" class="wide">Round</th><th scope="col" class="wide">Announced</th></tr></thead><tbody>${items.map((r) => `<tr><th scope="row">${r.url ? `<a href="${esc(ctx.tag(r.url, 'profile'))}">${esc(r.name)}</a>` : esc(r.name)}<span>${esc(r.place)}</span><small>${esc([r.round, short(r.date)].filter(Boolean).join(', '))}</small></th><td class="n"><b>${esc(/^\$/.test(r.amount) ? r.amount : `${r.amount}, about ${usd(r.usd)}`)}</b></td><td class="wide">${esc(r.round || 'Not stated')}</td><td class="wide">${day(r.date)}</td></tr>`).join('')}</tbody></table></div>`;

export const faq = (items) => `<section class="faq" aria-labelledby="faq"><h2 id="faq">Questions</h2>${items.map(([q, a]) => `<details><summary>${esc(q)}</summary><p>${a}</p></details>`).join('')}</section>`;
export const faqData = (items) => ({ '@type': 'FAQPage', mainEntity: items.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a.replace(/<[^>]+>/g, '') } })) });

export const signup = (ctx) => (ctx.config.kitFormId ? `<section class="signup" id="weekly" aria-labelledby="weekly-title"><div><h2 id="weekly-title">New raises by email, free</h2><p>A summary of who raised and what changed. From ${esc(ctx.config.owner)}, who also runs ProjectStartups.</p></div>
<form action="https://app.kit.com/forms/${esc(ctx.config.kitFormId)}/subscriptions" method="post"><label for="email">Your email address</label><div><input id="email" name="email_address" type="email" autocomplete="email" required><button>Send it to me</button></div><p>Unsubscribe in any email. <a href="${ctx.to('privacy')}">Privacy</a></p></form></section>` : '');

/** One offer at the end of a page, about the market the reader is looking at. */
export const offer = (ctx, market = '') => `<section class="offer" aria-labelledby="offer"><h2 id="offer">${market ? `${esc(market)} raises, every Monday` : 'Your market, every Monday'}</h2><p>One list with every new ${market ? `${esc(market)} ` : ''}raise we find, why to contact them now, and a link to the proof. ${esc(ctx.config.weeklyPrice)} for one market. Try it first: the next list is free.</p><p><a class="button" href="${ctx.to('pricing')}">See plans</a> <a href="${esc(ctx.sample(market))}">Ask for a free list</a></p></section>`;

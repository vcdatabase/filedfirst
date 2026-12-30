// The two briefs a client can pay for, each with the proof behind every line:
//   companies: who in their market just raised, and why to contact them now
//   investors: which firms are putting money into their market now (for founders who are raising)
import { workbook } from '../xlsx.js';
import { addDays, shortUsd } from './clean.js';
import { changes, describe, investors, percent } from './market.js';
import { dayNames, niceDate } from './signals.js';

const escape = (text) => String(text ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const isLink = (url) => /^https?:\/\//i.test(url ?? '');
const word = (text) => new RegExp(`(?<![\\p{L}\\d])${text.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\d])`, 'iu');
const list = (value) => (Array.isArray(value) ? value : String(value ?? '').split(',')).map((v) => v.trim()).filter(Boolean);
const plural = (n, one, many = one + 's') => `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`;
const join = (names) => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`);

/** profile: { sectors, places, stages, minUsd, maxUsd, keywords, exclude }. An empty line means "any". */
export function fits(raise, profile) {
  const text = `${raise.name}. ${raise.about ?? ''}. ${raise.sectors.join(', ')}`, place = [raise.city, raise.state, raise.country, raise.region].filter(Boolean).join(', ');
  const sectors = list(profile.sectors), places = list(profile.places), stages = list(profile.stages), keywords = list(profile.keywords), exclude = list(profile.exclude);
  if (sectors.length && !sectors.some((s) => raise.sectors.some((r) => r.toLowerCase() === s.toLowerCase()))) return false;
  if (places.length && !places.some((p) => word(p).test(place))) return false;
  if (stages.length && !stages.includes(raise.stage)) return false;
  if (keywords.length && !keywords.some((k) => word(k).test(text))) return false;
  if (exclude.some((k) => word(k).test(text))) return false;
  if (raise.usd && ((profile.minUsd && raise.usd < profile.minUsd) || (profile.maxUsd && raise.usd > profile.maxUsd))) return false;
  return Boolean(raise.usd) || !profile.minUsd || profile.unknownAmounts !== false;
}

export function marketName(profile) {
  const sectors = list(profile.sectors), places = list(profile.places);
  return `${sectors.length ? join(sectors.slice(0, 3)) : 'All sectors'}${places.length ? ` in ${join(places.slice(0, 3)).replace(/\bUnited States\b/, 'the United States').replace(/\bUnited Kingdom\b/, 'the United Kingdom')}` : ''}`;
}

/** Everything the brief says, as data. engine: from createEngine. gaps: from missingDays. */
export function brief(engine, client, { to, days = 7, today = to, gaps = [] }) {
  const { usable } = engine.get(), from = addDays(to, 1 - days), market = usable.filter((raise) => fits(raise, client));
  const inside = market.filter((r) => r.date >= from && r.date <= to), picks = inside.map((raise) => ({ raise, ...engine.score(raise, today) })).sort((a, b) => b.score - a.score || (b.raise.usd ?? 0) - (a.raise.usd ?? 0));
  const facts = [];

  // The last four periods of the same length, so a quiet week is called quiet.
  const before = [1, 2, 3, 4].map((n) => market.filter((r) => r.date >= addDays(from, -n * days) && r.date <= addDays(to, -n * days)).length), usually = before.reduce((a, b) => a + b, 0) / 4;
  // With days missing, a comparison would call a normal week quiet.
  facts.push(`${plural(inside.length, 'raise')} in your market ${days === 7 ? 'this week' : `in these ${days} days`}. ${usually && !gaps.length ? `The four ${days === 7 ? 'weeks' : 'periods'} before had ${Math.round(usually * 10) / 10} on average.` : ''}`.trim());
  if (gaps.length) facts.push(`Not covered yet: ${dayNames(gaps)}.`);
  const early = inside.filter((r) => r.status === 'Filed').length;
  if (early) facts.push(`${plural(early, 'raise')} came from SEC filings with no announcement found yet.`);
  const biggest = inside.filter((r) => r.usd).sort((a, b) => b.usd - a.usd)[0];
  if (biggest && inside.length > 1) facts.push(`The largest was ${biggest.name}, with ${biggest.amount || shortUsd(biggest.usd)}.`);
  const recent = market.filter((r) => r.date > addDays(to, -90) && r.date <= to), active = investors(recent, to).filter((i) => i.count >= 3).slice(0, 3);
  if (active.length) facts.push(`Most active investors in your market in the last 90 days: ${join(active.map((i) => `${i.name} (${i.count})`))}.`);
  const all = usable.filter((r) => r.date <= to), moves = changes(all.filter((r) => r.date > addDays(to, -180)), all.filter((r) => r.date > addDays(to, -360) && r.date <= addDays(to, -180)))
    .filter((c) => list(client.sectors).some((s) => s.toLowerCase() === c.name.toLowerCase()) || list(client.places).some((p) => p.toLowerCase() === c.name.toLowerCase()));
  for (const c of moves.slice(0, 2)) facts.push(`${c.name} made up ${percent(c.shareNow)} of all raises in the last six months, ${c.shareNow > c.shareThen ? 'up' : 'down'} from ${percent(c.shareThen)} in the six months before (${c.before} and ${c.now} raises).`);
  // Raises from the owner's older sheet were collected before the panel existed, so the brief may not claim that he checked each one.
  const checked = inside.length > 0 && inside.every((r) => r.origin !== 'sheet');
  return { client, market: marketName(client), from, to, today, facts, picks, count: inside.length, gaps, checked, year: describe(market) };
}

// ---------- The email ----------
const INK = '#1b1b23', TEXT = '#34343e', SOFT = '#5a5964', LINE = '#d8d8dd', BLUE = '#1d3fbb';
const link = (url, text) => (isLink(url) ? `<a href="${escape(url)}" style="color:${BLUE}">${escape(text)}</a>` : '');
/** Other currencies get their value in dollars beside them. */
export const amountOf = (raise) => (raise.amount && raise.usd && !raise.amount.startsWith('$') ? `${raise.amount} (about ${shortUsd(raise.usd)})` : raise.amount || shortUsd(raise.usd));
const money = (raise) => [amountOf(raise), raise.stage === 'Not stated' || raise.stage === 'Other' ? '' : raise.stage].filter(Boolean).join(' ') || 'Amount not disclosed';
const place = (raise) => [raise.city, raise.country === 'United States' ? raise.state || raise.country : raise.country].filter(Boolean).join(', ');
const proof = (raise) => [link(raise.filing?.url, 'SEC filing'), link(raise.press, 'Announcement'), link(raise.jobs?.url || raise.careers, 'Jobs'), link(raise.linkedin, 'LinkedIn')].filter(Boolean).join(' &nbsp; ');

const full = ({ raise, reasons, notes }) => `<tr><td style="padding:24px 0;border-top:1px solid ${LINE}">
<h2 style="margin:0;font-size:19px;line-height:1.3;color:${INK}">${isLink(raise.website) ? `<a href="${escape(raise.website)}" style="color:${INK}">${escape(raise.name)}</a>` : escape(raise.name)}</h2>
<p style="margin:2px 0 8px;font-size:15px;color:${INK}"><strong>${escape(money(raise))}</strong>${place(raise) ? `, ${escape(place(raise))}` : ''}</p>
${raise.about ? `<p style="margin:0 0 10px">${escape(raise.about)}</p>` : ''}
<p style="margin:0 0 4px;color:${INK}"><strong>Why now</strong></p>
<ul style="margin:0 0 10px;padding-left:20px">${reasons.filter((r) => r.kind !== 'proof').slice(0, 5).map((r) => `<li style="margin:2px 0">${escape(r.text)}</li>`).join('')}${notes.slice(0, 3).map((n) => `<li style="margin:2px 0">${escape(n)}</li>`).join('')}</ul>
${raise.investors?.length ? `<p style="margin:0 0 10px"><strong style="color:${INK}">Investors</strong> ${escape(raise.investors.slice(0, 8).join(', '))}${raise.investors.length > 8 ? ` and ${raise.investors.length - 8} more` : ''}</p>` : ''}
<p style="margin:0;font-size:14px;color:${SOFT}">${proof(raise)}</p></td></tr>`;

const short = ({ raise }) => `<tr><td style="padding:8px 12px 8px 0;border-top:1px solid ${LINE};vertical-align:top">${isLink(raise.website) ? link(raise.website, raise.name) : escape(raise.name)}<br><span style="font-size:13px;color:${SOFT}">${escape(place(raise))}</span></td>
<td style="padding:8px 0;border-top:1px solid ${LINE};vertical-align:top;white-space:nowrap">${escape(money(raise))}<br><span style="font-size:13px;color:${SOFT}">${escape(niceDate(raise.date))}</span></td></tr>`;

/** The parts both emails share. owner: { name, site, address }. sample: for someone who isn't a client yet. */
function page({ title, from, to, client, facts, body, about }, owner, sample) {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${escape(title)}</title></head>
<body style="margin:0;background:#ffffff"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:32px 20px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:620px;text-align:left;font:16px/1.55 Archivo,-apple-system,'Segoe UI',Arial,sans-serif;color:${TEXT}">
<tr><td style="padding-bottom:20px"><h1 style="margin:0 0 4px;font-size:27px;line-height:1.2;letter-spacing:-.02em;color:${INK}">${escape(title)}</h1>
<p style="margin:0;color:${SOFT}">${escape(niceDate(from))} to ${escape(niceDate(to))}.${client.company ? ` ${sample ? 'A free sample' : 'Prepared'} for ${escape(client.company)}.` : sample ? ' A free sample.' : ''}</p></td></tr>
<tr><td style="padding-bottom:20px">${facts.map((fact) => `<p style="margin:0 0 6px">${escape(fact)}</p>`).join('')}</td></tr>
${body}
<tr><td style="padding:24px 0 0;border-top:1px solid ${LINE};font-size:14px;color:${SOFT}"><p style="margin:0 0 8px">${about}</p>
<p style="margin:0">Found a mistake? Reply and I will correct it. ${sample ? 'If you would rather not hear from me, reply "stop". ' : ''}${escape(owner.name ?? '')}${owner.site ? `, ${link(owner.site, owner.site.replace(/^https?:\/\/(www\.)?|\/$/g, ''))}` : ''}${owner.address ? `<br>${escape(owner.address)}` : ''}</p></td></tr>
</table></td></tr></table></body></html>`;
}
const nothing = (text) => `<tr><td style="padding:24px 0;border-top:1px solid ${LINE}">${text}</td></tr>`;

export function briefHtml(data, owner, { sample = false, top = 10 } = {}) {
  const rest = data.picks.slice(top);
  return page({
    ...data, title: `New raises: ${data.market}`,
    body: (data.picks.slice(0, top).map(full).join('\n') || nothing('We found no raise in this market in this period.')) + (rest.length ? `<tr><td style="padding:24px 0 0;border-top:1px solid ${LINE}"><h2 style="margin:0 0 8px;font-size:19px;color:${INK}">${plural(rest.length, 'more raise')}</h2><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="font-size:15px">${rest.map(short).join('')}</table></td></tr>` : ''),
    about: `Every raise links to its source: the company's SEC filing, its announcement, or both.${data.checked ? ' A person checked each one before it was sent.' : ''} Companies are listed by how recent and how large the raise is, whether they are hiring, who invested, and whether it is public yet. Blank means not stated; nothing is estimated.`,
  }, owner, sample);
}

// ---------- The spreadsheet ----------
const col = (title, width) => ({ title, width });
const COLUMNS = [col('Company', 28), col('Website', 32), col('What it does', 60), col('Round', 13), col('Amount', 13), col('Amount in USD', 16), col('Date', 12), col('Investors', 55), col('Lead investor', 26), col('Sectors', 40), col('City', 18), col('State', 18), col('Country', 18), col('Why now', 80), col('Priority (0 to 100)', 18), col('Open jobs', 11), col('Jobs page', 36), col('LinkedIn', 40), col('Announcement', 50), col('SEC filing', 50), col('Checked against', 34)];
export function briefSheet(data) {
  return workbook([
    { name: 'Raises', columns: COLUMNS, rows: data.picks.map(({ raise: r, score, reasons, notes }) => [r.name, r.website, r.about, r.stage === 'Not stated' ? '' : r.stage, r.amount, r.usd ?? '', r.date, (r.investors ?? []).join(', '), (r.lead ?? []).join(', '), r.sectors.join(', '), r.city, r.state, r.country, [...reasons.map((x) => x.text), ...notes].join('. '), score, r.jobs?.open ?? '', r.jobs?.url || r.careers || '', r.linkedin, r.press, r.filing?.url ?? '', r.status === 'Confirmed' ? 'SEC filing and announcement' : r.status === 'Filed' ? 'SEC filing' : 'Announcement']) },
    { name: 'About', columns: [col('Item', 26), col('Value', 110)], rows: [['Market', data.market], ['Period', `${data.from} to ${data.to}`], ['Raises', data.count], ['Days not covered yet', data.gaps.length ? dayNames(data.gaps) : 'None'], ['Dollars', 'Other currencies are converted with European Central Bank rates around the date of the raise'], ['Priority', 'Recent up to 35, size up to 20, not announced yet 15, hiring up to 15, investors up to 10, proof up to 5'], ['Blank cells', 'Not stated in the sources read. Nothing is estimated']] },
  ]);
}

// ---------- Investors active in a market ----------
/** Who put money into raises like the client's own, newest and most active first. */
export function investorBrief(engine, client, { to, days = 180 }) {
  const { usable, firmOf } = engine.get(), from = addDays(to, 1 - days), market = usable.filter((r) => r.date >= from && r.date <= to && fits(r, client)), recent = addDays(to, -60);
  const picks = investors(market, to).map((i) => {
    const deals = market.filter((r) => r.backers.some((b) => b.id === i.id)).sort((a, b) => b.date.localeCompare(a.date)), firm = firmOf(i.name), details = deals.flatMap((r) => r.backers).find((b) => b.id === i.id);
    const together = new Map();
    for (const deal of deals) for (const b of deal.backers) if (b.id !== i.id) together.set(b.name, (together.get(b.name) ?? 0) + 1);
    return { ...i, website: details.website || firm.website || '', linkedin: details.linkedin || firm.linkedin || '', deals, fresh: deals.filter((r) => r.date > recent).length, partners: [...together].filter(([, n]) => n > 1).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([name]) => name) };
  }).filter((i) => i.website || i.count > 1).sort((a, b) => b.fresh * 2 + b.count - (a.fresh * 2 + a.count) || b.last.localeCompare(a.last));
  const facts = [`${plural(picks.length, 'investor')} took part in ${plural(market.length, 'raise')} like yours in the last ${days} days.`], busy = picks.filter((i) => i.fresh).length;
  if (busy) facts.push(`${plural(busy, 'of them', 'of them')} invested in the last 60 days.`);
  const typical = describe(market).median;
  if (typical && market.length >= 10) facts.push(`The middle raise was ${shortUsd(typical)}: half were larger, half smaller.`);
  return { client, market: `${marketName(client)}${list(client.stages).length ? `, ${join(list(client.stages))}` : ''}`, from, to, facts, picks, count: picks.length, gaps: [] };
}

const investorRow = (i) => `<tr><td style="padding:16px 0;border-top:1px solid ${LINE}"><h2 style="margin:0;font-size:18px;color:${INK}">${isLink(i.website) ? `<a href="${escape(i.website)}" style="color:${INK}">${escape(i.name)}</a>` : escape(i.name)}</h2>
<p style="margin:2px 0 6px">${plural(i.count, 'raise')} in this market, the last on ${escape(niceDate(i.last))}.${i.median ? ` Middle size ${shortUsd(i.median)}.` : ''}${i.partners.length ? ` Often invests with ${escape(join(i.partners))}.` : ''}</p>
<p style="margin:0;font-size:14px;color:${SOFT}">${i.deals.slice(0, 3).map((r) => `${link(r.press || r.filing?.url, r.name) || escape(r.name)} (${escape([r.amount || shortUsd(r.usd), r.stage === 'Not stated' ? '' : r.stage].filter(Boolean).join(' ') || 'not disclosed')})`).join(', ')}${isLink(i.linkedin) ? ` &nbsp; ${link(i.linkedin, 'LinkedIn')}` : ''}</p></td></tr>`;

export function investorHtml(data, owner, { sample = false, top = 25 } = {}) {
  return page({
    ...data, title: `Investors active now: ${data.market}`, body: data.picks.slice(0, top).map(investorRow).join('\n') || nothing('No investor was found in this market. Try a wider market.'),
    about: `Built from raises announced in this period, each linked to its announcement or SEC filing. Investors are listed by how many raises like yours they joined and how recently. It shows what they did, not what they will do.${data.picks.length > top ? ` The spreadsheet has all ${data.picks.length}.` : ''}`,
  }, owner, sample);
}
export function investorSheet(data) {
  return workbook([
    { name: 'Investors', columns: [col('Investor', 32), col('Website', 34), col('LinkedIn', 42), col('Raises in this market', 20), col('In the last 60 days', 18), col('Last raise', 12), col('Middle raise in USD', 19), col('Often invests with', 50), col('Examples', 80), col('Proof', 60)], rows: data.picks.map((i) => [i.name, i.website, i.linkedin, i.count, i.fresh, i.last, i.median ?? '', i.partners.join(', '), i.deals.slice(0, 5).map((r) => `${r.name} (${[amountOf(r), r.stage].filter(Boolean).join(' ')}, ${r.date})`).join('; '), i.deals[0].press || i.deals[0].filing?.url || '']) },
    { name: 'Raises', columns: [col('Company', 28), col('Website', 32), col('Round', 13), col('Amount', 13), col('Date', 12), col('Investors', 70), col('Place', 34), col('Proof', 60)], rows: [...new Map(data.picks.flatMap((i) => i.deals).map((r) => [r.id, r])).values()].sort((a, b) => b.date.localeCompare(a.date)).map((r) => [r.name, r.website, r.stage === 'Not stated' ? '' : r.stage, r.amount, r.date, (r.investors ?? []).join(', '), place(r), r.press || r.filing?.url || '']) },
  ]);
}

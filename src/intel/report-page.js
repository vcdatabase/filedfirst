// A market report as one self-contained web page, to publish or to send. facts: what the panel's Market screen shows.
import { shortUsd } from './clean.js';
import { percent } from './market.js';
import { dayNames, niceDate } from './signals.js';

const escape = (text) => String(text ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const n = (value) => value.toLocaleString('en-US');
const month = (key, style = 'short') => new Date(`${key}-01T00:00:00Z`).toLocaleDateString('en-US', { month: style, timeZone: 'UTC' });
const WIDE = new Set(['B2B', 'B2C', 'Enterprise', 'SaaS/Software', 'Hardware', 'Automation', 'Infrastructure', 'Consumer']);

const CSS = `:root{--blue:#0b6e7c;--ink:#10262b;--text:#2b4046;--soft:#4d6268;--line:#d5e1e2}*{box-sizing:border-box}body{margin:0;background:#fff;color:var(--text);font:17px/1.6 Archivo,-apple-system,"Segoe UI",Arial,sans-serif}
main{width:min(100% - 40px,760px);margin:0 auto;padding:56px 0 72px}h1{margin:0 0 12px;font-size:clamp(30px,6vw,44px);line-height:1.08;letter-spacing:-.03em;color:var(--ink);text-wrap:balance}h2{margin:52px 0 6px;font-size:23px;line-height:1.3;letter-spacing:-.01em;color:var(--ink)}p{margin:0 0 14px;max-width:66ch}
.lead{font-size:20px;line-height:1.5;color:var(--ink)}.soft{color:var(--soft);font-size:15px}a{color:var(--blue)}table{width:100%;border-collapse:collapse;font-size:15.5px;margin:14px 0 0}th,td{text-align:left;padding:8px 12px 8px 0;border-top:1px solid var(--line);vertical-align:middle}thead th{border:0;color:var(--soft);font-weight:500;font-size:14px}tbody th{font-weight:500;color:var(--ink)}
.num{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}.bar{width:42%}.bar i{display:block;height:14px;min-width:2px;background:var(--blue);border-radius:0 4px 4px 0}svg{display:block;width:100%;height:auto;margin-top:18px}svg text{font:13px Archivo,Arial,sans-serif;fill:var(--soft)}svg .v{fill:var(--ink);font-weight:600}li{margin:0 0 8px}ul{padding-left:22px;max-width:66ch}
@media(max-width:560px){.wide{display:none}.bar{width:32%}}@media print{main{padding:0}h2{break-after:avoid}tr{break-inside:avoid}}`;

const bars = (rows, head) => {
  const most = Math.max(...rows.map((r) => r.count), 1);
  return `<table><thead><tr><th>${head}</th><th class="bar"></th><th class="num">Raises</th><th class="num">Share</th><th class="num wide">Middle size</th></tr></thead><tbody>${rows.map((r) => `<tr><th scope="row">${escape(r.name)}</th><td class="bar"><i style="width:${((100 * r.count) / most).toFixed(1)}%"></i></td><td class="num">${n(r.count)}</td><td class="num">${percent(r.share)}</td><td class="num wide">${r.withAmount >= 5 ? shortUsd(r.median) : 'Too few'}</td></tr>`).join('')}</tbody></table>`;
};

function columns(months) {
  const most = Math.max(...months.map((m) => m.count), 1), W = 720, H = 210, slot = W / months.length, width = Math.min(24, slot * 0.6), tall = 150;
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Raises per month: ${months.map((m) => `${month(m.name, 'long')} ${m.count}`).join(', ')}"><line x1="0" x2="${W}" y1="${tall + 26}" y2="${tall + 26}" stroke="#d1d5db"/>${months.map((m, i) => {
    const h = Math.max(2, (m.count / most) * tall), x = i * slot + (slot - width) / 2, y = tall + 26 - h;
    return `<path d="M${x},${tall + 26}V${y + 4}a4,4 0 0 1 4,-4h${width - 8}a4,4 0 0 1 4,4V${tall + 26}z" fill="#0b6e7c"/><text class="v" x="${x + width / 2}" y="${y - 7}" text-anchor="middle">${n(m.count)}</text><text x="${x + width / 2}" y="${tall + 46}" text-anchor="middle">${month(m.name)}</text>`;
  }).join('')}</svg>`;
}

export function marketReport(facts, filter, owner) {
  const what = [filter.sector, filter.stage].filter(Boolean).join(' '), where = filter.region ? ` in ${filter.region}` : '', year = facts.from.slice(0, 4) === facts.to.slice(0, 4) ? facts.to.slice(0, 4) : '';
  const title = `${what ? `${what} raises` : 'Startup raises'}${where}${year ? ` in ${year}` : ''}`, sectors = facts.sectors.filter((s) => !WIDE.has(s.name) && s.name !== filter.sector).slice(0, 12), stages = facts.stages.filter((s) => !['Other', 'Not stated', 'Bridge'].includes(s.name));
  const lastFull = facts.to.endsWith('-31') || facts.to.endsWith('-30') ? '' : ` The last month is not complete: records end on ${niceDate(facts.to)}.`, missing = facts.gaps?.length ? ` Days not collected: ${facts.gaps.length > 12 ? facts.gaps.length : dayNames(facts.gaps)}.` : '';
  const moved = facts.changes.map((c) => `<li><strong>${escape(c.name)}</strong> went from ${percent(c.shareThen)} to ${percent(c.shareNow)} of raises (${n(c.before)} before ${niceDate(facts.middle)}, ${n(c.now)} after).</li>`).join('');
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${escape(title)}</title><meta name="description" content="What ${n(facts.count)} recorded raises show: rounds, sectors, sizes and the most active investors."><style>${CSS}</style></head><body><main>
<h1>${escape(title)}</h1><p class="lead">What ${n(facts.count)} raises by ${n(facts.companies)} companies show, from ${niceDate(facts.from)} to ${niceDate(facts.to)}. The middle raise was ${shortUsd(facts.median)}.</p>
${facts.months.length > 1 ? `<h2>Raises per month</h2>${columns(facts.months)}<p class="soft">${(lastFull + missing).trim()}</p>` : ''}
${moved ? `<h2>What changed</h2><p>Comparing the first half of the period with the second, these moved more than chance explains.</p><ul>${moved}</ul>` : ''}
<h2>Round by round</h2>${bars(stages, 'Round')}<p class="soft" style="margin-top:12px">${n(facts.stages.find((s) => s.name === 'Not stated')?.count ?? 0)} raises did not state a round.</p>
${sectors.length ? `<h2>Sectors</h2><p class="soft">A company can have several sectors, so the shares add up to more than 100%.</p>${bars(sectors, 'Sector')}` : ''}
${filter.region ? '' : `<h2>Countries</h2>${bars(facts.countries.slice(0, 10), 'Country')}`}
<h2>Most active investors</h2><table><thead><tr><th>Investor</th><th class="num">Raises</th><th class="num wide">Last 90 days</th><th class="wide">Mostly in</th></tr></thead><tbody>${facts.investors.slice(0, 20).map((i) => `<tr><th scope="row">${escape(i.name)}</th><td class="num">${n(i.count)}</td><td class="num wide">${n(i.last90)}</td><td class="wide">${escape(i.sectors.slice(0, 2).join(', '))}</td></tr>`).join('')}</tbody></table>
<h2>About this data</h2><p>These are raises recorded from public announcements and SEC filings, each with a link to its source. It is not every raise in the world: companies that announced nothing, or only in places we don't read, are missing. Amounts in other currencies were converted with European Central Bank rates around the date of the raise. ${n(facts.withAmount)} of the ${n(facts.count)} raises stated an amount. Changes are listed only when both periods have at least 100 raises and the difference is over three standard errors.</p>
<p>By ${escape(owner.name)}${owner.site ? `, <a href="${escape(owner.site)}">${escape(owner.site.replace(/^https?:\/\/(www\.)?|\/$/g, ''))}</a>` : ''}. Found a mistake? Tell me and I will correct it.</p></main></body></html>`;
}

// Builds the website from store/ into dist/, and a draft of the monthly email into newsletter/.
//   node src/build-site.js             the public site
//   node src/build-site.js --preview   the same site with links that work from any folder, into dist-preview/
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { readStore } from './store.js';
import { checker, investorPage, investorsPage, marketPage, marketsIndex, placePage, placesIndex, report, roundPage, roundsIndex } from './website/insight-pages.js';
import { context, layout } from './website/layout.js';
import { brand, day, esc, monthName, plural, shortPlace, usd } from './website/parts.js';
import { announcedPage, home, missing, monthPage, quietPage, raisePage, raisesPage, searchIndex, searchPage, withSlugs } from './website/raise-pages.js';
import { GUIDES, about, guidePage, guidesIndex, pricing, privacy, terms } from './website/text-pages.js';
import { USES, usePage, weekPage } from './website/use-pages.js';
import { withNews } from './told.js';
import { marketName, slugOf } from './website/words.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const SHOWN = 30; // days on the page of new raises; older months get their own page
const sum = (records) => records.reduce((total, r) => total + r.raised, 0);
const middle = (list) => { const s = [...list].sort((a, b) => a - b), m = s.length / 2; return s.length % 2 ? s[Math.floor(m)] : Math.round((s[m - 1] + s[m]) / 2); };

// ---------- Monthly email ----------

/** A draft for Kit. The owner copies it, adds a sentence and sends it. */
export function newsletter(config, month, records) {
  const top = [...records].sort((a, b) => b.raised - a.raised).slice(0, 10), quiet = records.filter((r) => !r.announcement), name = monthName(month), subject = `${plural(records.length, 'startup')} filed a raise in ${name}`, page = (r) => `${config.url}/raises/${r.slug}/`;
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>${esc(subject)}</title></head>
<body style="font:16px/1.5 Arial,sans-serif;max-width:600px;margin:24px auto;color:#10262b">
<p style="background:#dff1f1;padding:12px"><b>Draft for Kit.</b> Copy the subject below, then copy everything under the line into a new broadcast. Add a sentence of your own at the top.<br><b>Subject:</b> ${esc(subject)}</p>
<hr>
<p>Hi,</p>
<p>In ${name}, <b>${plural(records.length, 'startup raise')}</b> worth ${usd(sum(records))} appeared in SEC filings. The middle one was ${usd(middle(records.map((r) => r.raised)))}. For ${quiet.length} of them, I found no announcement.</p>
<p><b>The ${top.length} largest</b></p>
<ol>${top.map((r) => `<li><a href="${esc(page(r))}">${esc(brand(r.name))}</a>: ${usd(r.raised)}, ${esc(shortPlace(r))}${r.about ? `. ${esc(r.about)}` : ''}${r.announcement ? '' : ' <i>No announcement found.</i>'}</li>`).join('')}</ol>
<p><a href="${esc(config.url)}/raises/${month}/">See every raise from ${name}</a></p>
<p>The amounts are what each company reported, and some include older investments that were turned into shares.</p>
<p>Want this for your market every Monday? <a href="${esc(config.url)}/pricing/">The first list is free</a>.</p>
<p>${esc(config.owner)}<br>${esc(config.name)}</p>
</body></html>
`;
}

// ---------- Build ----------

/** The owner opens his panel from here. The panel itself is a private page in his Claude account: this page holds a link and no data. */
const doorway = (ctx, link) => ({ title: `Owner sign-in | ${ctx.config.name}`, description: 'For the owner of this website.', index: false, body: `<h1>Owner sign-in</h1><p class="lead">The admin panel opens only for the owner of ${esc(ctx.config.name)}, signed in to Claude.</p><p><a class="button" href="${esc(link)}">Open the admin panel</a></p><p class="note">Looking for raises? <a href="${ctx.to('raises')}">See the newest filings</a>.</p>` });

export function build({ root = ROOT, today = new Date().toISOString().slice(0, 10), preview = false, out = join(root, preview ? 'dist-preview' : 'dist') } = {}) {
  const toldFile = join(root, 'store', 'sister.json'), told = existsSync(toldFile) || root === ROOT ? JSON.parse(readFileSync(toldFile, 'utf8')) : JSON.parse(readFileSync(join(ROOT, 'store', 'sister.json'), 'utf8'));
  const newsFile = join(root, 'store', 'news.json'), known = [...(told.known ?? []), ...(existsSync(newsFile) ? JSON.parse(readFileSync(newsFile, 'utf8')).map((n) => [n.name, n.date, n.url]) : [])];
  const store = [...readStore(join(root, 'store', 'filings.jsonl')).values()], records = withNews(withSlugs(store.filter((r) => r.answer === 'YES')), known).sort((a, b) => b.date.localeCompare(a.date) || b.raised - a.raised);
  if (!records.length) throw new Error('There is nothing in store/ to publish, so the site was not built. Run the scraper with --publish first.');
  const coverage = JSON.parse(readFileSync(join(root, 'store', 'coverage.json'), 'utf8')), own = join(root, 'store', 'insights.json'), d = JSON.parse(readFileSync(existsSync(own) ? own : join(ROOT, 'store', 'insights.json'), 'utf8'));
  for (const i of d.investors) i.markets = i.markets.map(marketName);
  rmSync(out, { recursive: true, force: true });
  cpSync(join(ROOT, 'site-assets'), out, { recursive: true });
  const config = { ...JSON.parse(readFileSync(join(ROOT, 'site.config.json'), 'utf8')), version: createHash('sha256').update(readFileSync(join(out, 'style.css'))).update(readFileSync(join(out, 'site.js'))).digest('hex').slice(0, 8) };
  config.today = today;
  const firmOf = (url) => /vclistnetwork\.com\/firms\/([^/]+)\//.exec(url ?? '')?.[1] ?? '', profiled = new Map(d.investors.filter((i) => told.investors[firmOf(i.url)]).map((i) => [firmOf(i.url), `investors/${slugOf(i.name)}`])), investor = (url) => profiled.get(firmOf(url)) ?? '', firm = (url) => told.investors[firmOf(url)];
  const pages = [], save = (file, text) => { mkdirSync(join(out, file, '..'), { recursive: true }); writeFileSync(join(out, file), text); };
  const write = (path, make, changed = config.published) => { const ctx = { ...context(config, path, { preview }), investor, firm, year: d.to.slice(0, 4) }, page = make(ctx); save(join(path, 'index.html'), layout(ctx, page)); if (page.index !== false) pages.push({ path, changed, title: page.title, description: page.description }); };

  const start = new Date(Date.parse(coverage.to) - (SHOWN - 1) * 864e5).toISOString().slice(0, 10), recent = records.filter((r) => r.date >= start), newest = records[0].date;
  const months = [...new Set(records.map((r) => r.date.slice(0, 7)))].filter((m) => m < newest.slice(0, 7)).sort().reverse();
  const counts = { raises: recent.length, 'not-announced': recent.filter((r) => !r.announcement).length, announced: told.announced.length };
  write('', (ctx) => home(ctx, d, recent, told), newest);
  write('raises', (ctx) => raisesPage(ctx, recent, coverage, months, counts), newest);
  write('this-week', (ctx) => weekPage(ctx, d, recent, told), newest);
  for (const use of USES) write(`for/${use.slug}`, (ctx) => usePage(ctx, d, recent, use), newest);
  write('not-announced', (ctx) => quietPage(ctx, recent, counts), newest);
  write('announced', (ctx) => announcedPage(ctx, told, counts), told.to);
  for (const i of d.investors) if (investor(i.url)) write(investor(i.url), (ctx) => investorPage(ctx, d, i, told.investors[firmOf(i.url)]));
  if (config.adminUrl) write('admin', (ctx) => doorway(ctx, config.adminUrl));
  for (const r of records) write(`raises/${r.slug}`, (ctx) => raisePage(ctx, d, r, recent, told), r.date);
  for (const m of months) write(`raises/${m}`, (ctx) => monthPage(ctx, m, records.filter((r) => r.date.startsWith(m))), records.find((r) => r.date.startsWith(m)).date);
  write('markets', (ctx) => marketsIndex(ctx, d)); write('places', (ctx) => placesIndex(ctx, d)); write('rounds', (ctx) => roundsIndex(ctx, d)); write('investors', (ctx) => investorsPage(ctx, d));
  for (const m of d.markets) write(`markets/${slugOf(marketName(m.name))}`, (ctx) => marketPage(ctx, d, m, told));
  for (const p of d.places) write(`places/${p.slug}`, (ctx) => placePage(ctx, d, p));
  for (const r of d.rounds) write(`rounds/${r.slug}`, (ctx) => roundPage(ctx, d, r));
  write(`reports/startup-funding-${d.to.slice(0, 4)}`, (ctx) => report(ctx, d));
  write('round-size-checker', (ctx) => checker(ctx, d));
  write('guides', guidesIndex);
  for (const g of GUIDES) write(`guides/${g.slug}`, (ctx) => guidePage(ctx, d, recent, g));
  write('pricing', (ctx) => pricing(ctx, d, recent)); write('about', (ctx) => about(ctx, d, coverage)); write('privacy', privacy); write('terms', terms); write('search', searchPage);
  const lost = context(config, '', { base: preview ? '' : `${config.url}/`, preview }); // this page can appear at any address, so its links are complete
  save('404.html', layout(lost, missing(lost)));

  save('search.json', JSON.stringify(searchIndex(d, records, GUIDES, lost.tag, told, investor)));
  save('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${pages.map((p) => `<url><loc>${config.url}/${p.path && `${p.path}/`}</loc><lastmod>${p.changed}</lastmod></url>`).join('')}</urlset>\n`);
  if (config.indexNowKey) save(`${config.indexNowKey}.txt`, config.indexNowKey);
  save('robots.txt', `User-agent: *\nAllow: /\n\nSitemap: ${config.url}/sitemap.xml\n`);
  save('feed.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom"><channel><atom:link rel="hub" href="https://pubsubhubbub.appspot.com/"/><atom:link rel="self" type="application/rss+xml" href="${config.url}/feed.xml"/><title>${esc(config.name)}: new raises</title><link>${config.url}/</link><description>Startups that just raised money, from their SEC filings</description>${recent.slice(0, 50).map((r) => `<item><title>${esc(brand(r.name))} raised ${usd(r.raised)}</title><link>${config.url}/raises/${r.slug}/</link><guid isPermaLink="false">${r.id}</guid><pubDate>${new Date(`${r.date}T12:00:00Z`).toUTCString()}</pubDate><description>${esc(`${r.about ? `${r.about} ` : ''}${shortPlace(r)}. ${r.announcement ? 'Announced.' : 'No announcement found.'}`)}</description></item>`).join('')}</channel></rss>\n`);
  const important = ['', 'this-week', 'raises', 'not-announced', 'markets', 'places', 'rounds', 'investors', 'announced', `reports/startup-funding-${d.to.slice(0, 4)}`, 'round-size-checker', ...GUIDES.map((g) => `guides/${g.slug}`), 'about', 'pricing'];
  save('llms.txt', `# ${config.name}\n\n> Startups that just raised money, found in SEC Form D filings and checked against announcements. Also round sizes, markets, places and active investors, counted from ${d.all.count} raises announced ${day(d.from)} to ${day(d.to)}.\n\n${important.map((path) => { const p = pages.find((x) => x.path === path); return `- [${p.title.replace(` | ${config.name}`, '')}](${config.url}/${path && `${path}/`}): ${p.description}`; }).join('\n')}\n`);

  // The draft of the monthly email is written once, when the month is over. It never overwrites the owner's changes.
  const complete = months.filter((m) => { const [y, n] = m.split('-').map(Number); return today >= new Date(Date.UTC(y, n, 2)).toISOString().slice(0, 10); });
  if (!preview) for (const m of complete) { const file = join(root, 'newsletter', `${m}.html`); mkdirSync(join(root, 'newsletter'), { recursive: true }); if (!existsSync(file)) writeFileSync(file, newsletter(config, m, records.filter((r) => r.date.startsWith(m)))); }
  return { companies: records.length, recent: recent.length, months, complete, pages, out };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const result = build({ preview: process.argv.includes('--preview') });
  console.log(`Built ${result.out}: ${result.pages.length} pages, ${result.companies} raises.`);
}

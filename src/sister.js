// Takes what the website shows from the owner's two other sites: startups that announced a raise in the last weeks (ProjectStartups)
// and who the busiest investors are (VCListNetwork). Everything here is public on those sites. Only a recent part is taken, never the full lists.
// Run after each monthly import: node src/sister.js <folder of projectstartups.com> <folder of vclistnetwork.com>
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { cleanPlace, toUsd } from './intel/clean.js';
import { createRates, savedRates } from './intel/rates.js';

const DAYS = 30, HOME = fileURLToPath(new URL('..', import.meta.url));
/** The settings at the top of a page: name: "text", name: ["a", "b"] or name: 2019 */
export const front = (text) => Object.fromEntries([...text.split(/^---$/m)[1].matchAll(/^(\w+): (.+)$/gm)].map(([, key, value]) => { try { return [key, JSON.parse(value)]; } catch { return [key, value.trim()]; } }));
const pages = (folder) => readdirSync(folder).filter((f) => f.endsWith('.md') && !f.startsWith('_')).map((f) => front(readFileSync(join(folder, f), 'utf8')));

export function sister(startups, vclist, busiest) {
  const usdFor = createRates(savedRates());
  const area = (hq) => { const p = cleanPlace(hq); return p.country === 'United States' ? p.state || p.country : p.country; };
  const all = pages(join(startups, 'content', 'startups')).filter((s) => /^\d{4}-\d\d-\d\d$/.test(s.announcement_date)), to = all.map((s) => s.announcement_date).sort().at(-1), from = new Date(Date.parse(to) - (DAYS - 1) * 864e5).toISOString().slice(0, 10);
  const announced = all.filter((s) => s.announcement_date >= from).sort((a, b) => b.announcement_date.localeCompare(a.announcement_date) || a.title.localeCompare(b.title)).map((s) => ({
    name: s.title, about: s.startup_description ?? '', round: s.funding_round ?? '', amount: s.funding_amount ?? '', usd: toUsd(s.funding_amount, s.announcement_date, usdFor), area: area(s.headquarter), date: s.announcement_date, place: s.headquarter ?? '', markets: (s.markets ?? []).slice(0, 4), investors: (s.investors ?? []).slice(0, 3), more: Math.max(0, (s.investors ?? []).length - 3), url: `https://projectstartups.com/startups/${s.slug}/`,
  }));
  // Name, day and link of every raise since the summer, so that a filing isn't called unannounced when ProjectStartups has its announcement.
  const since = new Date(Date.parse(to) - 180 * 864e5).toISOString().slice(0, 10), known = all.filter((s) => s.announcement_date >= since).map((s) => [s.title, s.announcement_date, `https://projectstartups.com/startups/${s.slug}/`]);
  const read = (name) => JSON.parse(readFileSync(join(vclist, 'data', name), 'utf8')), activity = read('firm_activity.json'), firms = new Map(pages(join(vclist, 'content', 'firms')).map((f) => [f.slug, f]));
  const investors = {};
  for (const { url } of busiest) {
    const slug = /\/firms\/([^/]+)\//.exec(url ?? '')?.[1], f = firms.get(slug), a = activity[slug];
    if (!f) continue;
    investors[slug] = { about: f.description ?? '', offices: (f.offices ?? []).slice(0, 4), stages: f.stages ?? [], sectors: (f.sectors ?? []).slice(0, 6), geography: f.investment_geography ?? '', founded: f.founded_year ?? null, website: f.website ?? '', deals: a?.deals ?? 0, rounds: a?.rounds ?? [], with: (a?.co ?? []).map((c) => ({ name: c.title, slug: c.slug, rounds: c.rounds })) };
  }
  return { from, to, announced, investors, known };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [startups, vclist] = process.argv.slice(2);
  if (!startups || !vclist) throw new Error('Give the folders of projectstartups.com and vclistnetwork.com');
  const result = sister(startups, vclist, JSON.parse(readFileSync(join(HOME, 'store', 'insights.json'), 'utf8')).investors);
  writeFileSync(join(HOME, 'store', 'sister.json'), JSON.stringify(result) + '\n');
  console.log(`${result.announced.length} announced raises (${result.from} to ${result.to}), ${Object.keys(result.investors).length} investors`);
}

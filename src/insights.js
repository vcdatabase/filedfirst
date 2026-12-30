// Turns the owner's private raises into the summaries that the website shows: counts, medians and the most active investors
// per market, place and round. Only results go into store/insights.json, never the raw table.
// Run: node src/insights.js <private folder> [folder of projectstartups.com, to link its profiles]
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openDb } from './db.js';
import { addDays, daysBetween, median } from './intel/clean.js';
import { createEngine } from './intel/engine.js';
import { changes, investors } from './intel/market.js';
import { slugOf } from './website/names.js';

const ENOUGH = 40; // fewer raises say little about a market
const SKIP = /^(?:B2B|B2C|Enterprise|Other|Consumer|Software)$/; // who buys, not what is sold
const count = (list, keys) => { const all = new Map(); for (const item of list) for (const key of new Set([keys(item)].flat())) if (key) all.set(key, [...(all.get(key) ?? []), item]); return [...all].sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0])); };
const amounts = (list) => list.map((r) => r.usd).filter(Boolean).sort((a, b) => a - b);
const at = (sorted, share) => (sorted.length ? Math.round(sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * share))]) : null);
const cityOf = (r) => (r.city === 'New York' ? 'New York City' : r.city); // the sheet writes it both ways, and New York is also a state
const ROUNDS = ['Pre-Seed', 'Seed', 'Series A', 'Series B', 'Series C', 'Series D'];

export function insights(raises, { profiles = new Map(), firms = {} } = {}) {
  const from = raises.reduce((a, r) => (r.date < a ? r.date : a), raises[0].date), to = raises.reduce((a, r) => (r.date > a ? r.date : a), raises[0].date), middle = addDays(from, Math.floor(daysBetween(from, to) / 2));
  const months = [...new Set(raises.map((r) => r.date.slice(0, 7)))].sort();
  const link = (name) => firms[name] ?? '';
  const biggest = (list) => [...list].filter((r) => r.usd).sort((a, b) => b.usd - a.usd).slice(0, 10).map((r) => ({ name: r.name, amount: r.amount, usd: Math.round(r.usd), round: r.stage === 'Not stated' ? '' : r.stage, date: r.date, place: [r.city, r.country].filter(Boolean).join(', '), url: profiles.get(r.id) ?? '' }));
  const slice = (list, { deep = true } = {}) => {
    const money = amounts(list), size = (part) => { const m = amounts(part); return m.length >= 8 ? Math.round(median(m)) : null; };
    return {
      count: list.length, companies: new Set(list.map((r) => r.company)).size, stated: money.length, usd: Math.round(money.reduce((a, b) => a + b, 0)), median: size(list), low: money.length >= 20 ? at(money, 0.25) : null, high: money.length >= 20 ? at(money, 0.75) : null,
      months: months.map((m) => list.filter((r) => r.date.startsWith(m)).length),
      rounds: ROUNDS.map((name) => { const part = list.filter((r) => r.stage === name), m = amounts(part); return { name, count: part.length, stated: m.length, median: size(part), low: m.length >= 12 ? at(m, 0.25) : null, high: m.length >= 12 ? at(m, 0.75) : null }; }).filter((r) => r.count),
      ...(deep && {
        markets: count(list, (r) => r.sectors.filter((s) => !SKIP.test(s))).slice(0, 10).map(([name, part]) => ({ name, count: part.length, median: size(part) })),
        countries: count(list, (r) => r.country).slice(0, 8).map(([name, part]) => ({ name, count: part.length })), cities: count(list, (r) => (r.city && r.country ? `${cityOf(r)}, ${r.country === 'United States' ? r.state : r.country}` : '')).slice(0, 8).map(([name, part]) => ({ name, count: part.length })),
        investors: investors(list, to).filter((i) => i.count >= 2).slice(0, 12).map((i) => ({ name: i.name, count: i.count, last: i.last, url: link(i.name) })), biggest: biggest(list),
      }),
    };
  };
  const pages = (groups, kind) => groups.filter(([, list]) => list.length >= ENOUGH).map(([name, list]) => ({ slug: slugOf(name), name, ...(kind && { kind }), share: list.length / raises.length, ...slice(list) }));
  const moved = changes(raises.filter((r) => r.date > middle), raises.filter((r) => r.date <= middle)).filter((c) => !SKIP.test(c.name)).map((c) => ({ name: c.name, before: c.before, now: c.now, shareThen: c.shareThen, shareNow: c.shareNow }));
  return {
    from, to, middle, months, all: slice(raises), changes: moved,
    markets: pages(count(raises, (r) => r.sectors.filter((s) => !SKIP.test(s)))),
    places: [...pages(count(raises, (r) => r.country), 'country'), ...pages(count(raises, (r) => (r.country === 'United States' ? r.state.replace(/^Washington$/, 'Washington State') : '')), 'state'), ...pages(count(raises, (r) => (r.city && r.city !== 'Singapore' ? `${cityOf(r)}|${r.country === 'United States' ? r.state : r.country}` : '')), 'city').map((p) => { const [name, inside] = p.name.split('|'); return { ...p, name, inside, slug: slugOf(name) }; })].filter((p, i, list) => list.findIndex((q) => q.slug === p.slug) === i),
    rounds: ROUNDS.map((name) => ({ slug: slugOf(name), name, ...slice(raises.filter((r) => r.stage === name)) })),
    investors: investors(raises, to).slice(0, 100).map((i) => ({ name: i.name, count: i.count, last90: i.last90, previous90: i.previous90, markets: i.sectors.filter((s) => !SKIP.test(s)).slice(0, 2), last: i.last, url: link(i.name) })),
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [, , folder, sister] = process.argv, db = openDb(folder), profiles = new Map();
  const { usable } = createEngine(db).get(), sheet = usable.filter((r) => r.origin === 'sheet');
  if (sister) {
    const host = (url) => String(url ?? '').toLowerCase().replace(/^https?:\/\/(?:www\.)?/, '').split('/')[0], known = new Map();
    for (const file of readdirSync(join(sister, 'content', 'startups'))) { const text = readFileSync(join(sister, 'content', 'startups', file), 'utf8'), read = (key) => new RegExp(`^${key}: "([^"]*)"`, 'm').exec(text)?.[1] ?? ''; if (read('slug')) known.set(`${host(read('startup_website'))}|${read('announcement_date')}`, `https://projectstartups.com/startups/${read('slug')}/`); }
    for (const r of sheet) { const url = known.get(`${host(r.website)}|${r.date}`); if (url) profiles.set(r.id, url); }
  }
  const links = sister && join(sister, 'data', 'investor_links.json'), result = insights(sheet, { profiles, firms: links && existsSync(links) ? JSON.parse(readFileSync(links, 'utf8')) : {} });
  writeFileSync(fileURLToPath(new URL('../store/insights.json', import.meta.url)), JSON.stringify(result) + '\n');
  console.log(`${result.all.count} raises, ${result.markets.length} markets, ${result.places.length} places, ${profiles.size} linked profiles`);
}

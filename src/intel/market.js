// Counts what happened in a market, and finds changes that are too big to be chance.
import { ROUNDS, WIDE, addDays, daysBetween, median, shortUsd } from './clean.js';

const tally = (raises, keysOf) => {
  const groups = new Map();
  for (const raise of raises) for (const key of new Set([keysOf(raise)].flat().filter(Boolean))) groups.set(key, [...(groups.get(key) ?? []), raise]);
  return groups;
};
const known = (raises) => raises.map((r) => r.usd).filter(Boolean);
const sum = (values) => values.reduce((a, b) => a + b, 0);
const table = (groups, total) => [...groups].map(([name, list]) => ({ name, count: list.length, share: list.length / total, usd: sum(known(list)), median: median(known(list)), withAmount: known(list).length }))
  .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));

export function describe(raises) {
  const total = raises.length, amounts = known(raises), months = tally(raises, (r) => r.date.slice(0, 7));
  return {
    count: total, companies: new Set(raises.map((r) => r.company)).size, usd: sum(amounts), withAmount: amounts.length, median: median(amounts),
    months: table(months, total).sort((a, b) => a.name.localeCompare(b.name)),
    stages: table(tally(raises, (r) => r.stage), total).sort((a, b) => ROUNDS.indexOf(a.name) - ROUNDS.indexOf(b.name)),
    sectors: table(tally(raises, (r) => r.sectors), total), countries: table(tally(raises, (r) => r.country), total), regions: table(tally(raises, (r) => r.region), total),
    cities: table(tally(raises, (r) => (r.city ? `${r.city}, ${r.country}` : '')), total),
    biggest: raises.filter((r) => r.usd).sort((a, b) => b.usd - a.usd).slice(0, 15),
  };
}

/** Investors by number of raises. Names written in different ways count as one firm when your list knows them. */
export function investors(raises, today) {
  const recent = addDays(today, -90), before = addDays(today, -180);
  return [...tally(raises, (r) => r.backers.map((b) => b.id))].map(([id, list]) => {
    const sectors = table(tally(list, (r) => r.sectors.filter((s) => !WIDE.has(s))), list.length).slice(0, 3).map((s) => s.name);
    return {
      id, name: list.flatMap((r) => r.backers).find((b) => b.id === id).name, count: list.length, companies: new Set(list.map((r) => r.company)).size,
      last90: list.filter((r) => r.date > recent).length, previous90: list.filter((r) => r.date > before && r.date <= recent).length,
      last: list.map((r) => r.date).sort().at(-1), sectors, stages: table(tally(list, (r) => (r.stage === 'Not stated' ? '' : r.stage)), list.length).slice(0, 2).map((s) => s.name), median: median(known(list)),
    };
  }).sort((a, b) => b.count - a.count || b.last.localeCompare(a.last));
}

/** Investors that backed the same companies most often. */
export function pairs(raises, atLeast = 3) {
  const found = new Map();
  for (const raise of raises) {
    const names = raise.backers.slice(0, 40).sort((a, b) => a.id.localeCompare(b.id));
    for (let i = 0; i < names.length; i++) for (let j = i + 1; j < names.length; j++) {
      const key = `${names[i].id}|${names[j].id}`, pair = found.get(key) ?? { a: names[i].name, b: names[j].name, companies: new Set() };
      pair.companies.add(raise.company);
      found.set(key, pair);
    }
  }
  return [...found.values()].map((p) => ({ ...p, count: p.companies.size })).filter((p) => p.count >= atLeast).sort((a, b) => b.count - a.count);
}

/** Companies that raised more than once, with the shortest gap first. */
export function repeats(raises) {
  return [...tally(raises, (r) => r.company)].filter(([, list]) => list.length > 1).map(([company, list]) => {
    const rounds = [...list].sort((a, b) => a.date.localeCompare(b.date));
    return { company, name: rounds.at(-1).name, rounds, days: daysBetween(rounds.at(-2).date, rounds.at(-1).date) };
  }).filter((c) => c.days >= 21).sort((a, b) => a.days - b.days); // nearer than three weeks is usually one round reported twice
}

const FEW = 15, SURE = 3; // at least 15 raises, and a gap of 3 standard errors: chance alone gives that about once in 370 tries
/**
 * Compares shares, not counts, so a quiet month or a missing day in our records cannot look like a trend.
 * recent and before are lists of raises from two periods.
 */
export function changes(recent, before) {
  const found = [];
  const look = (kind, keysOf, skip = () => false) => {
    const now = tally(recent, keysOf), then = tally(before, keysOf);
    for (const name of new Set([...now.keys(), ...then.keys()])) {
      if (skip(name)) continue;
      const a = now.get(name)?.length ?? 0, b = then.get(name)?.length ?? 0;
      if (Math.max(a, b) < FEW) continue;
      const p = (a + b) / (recent.length + before.length), error = Math.sqrt(p * (1 - p) * (1 / recent.length + 1 / before.length));
      const shareNow = a / recent.length, shareThen = b / before.length, strength = (shareNow - shareThen) / error;
      if (Math.abs(strength) >= SURE) found.push({ kind, name, now: a, before: b, shareNow, shareThen, strength });
    }
  };
  if (recent.length < 100 || before.length < 100) return found;
  look('sector', (r) => r.sectors, (name) => WIDE.has(name) && name !== 'AI/ML');
  look('country', (r) => r.country);
  look('stage', (r) => r.stage, (name) => name === 'Not stated' || name === 'Other');
  return found.sort((a, b) => Math.abs(b.strength) - Math.abs(a.strength));
}

/** Investors that became clearly more active in the last 90 days. */
export const waking = (list) => list.filter((i) => i.last90 >= 5 && i.last90 >= 2 * Math.max(1, i.previous90)).sort((a, b) => b.last90 - b.previous90 - (a.last90 - a.previous90));

export const percent = (share) => `${share >= 0.0995 ? Math.round(share * 100) : Math.round(share * 1000) / 10}%`;
export const money = shortUsd;

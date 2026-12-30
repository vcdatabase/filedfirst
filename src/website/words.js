// Which page a market, a place or an industry belongs to.
import { marketName, slugOf } from './names.js';
export { inline, marketName, placeName, slugOf } from './names.js';

// The SEC's own industry names, and the market page that comes closest.
const SEC = { Biotechnology: 'BioTech', 'Other Health Care': 'HealthTech', Computers: 'Hardware', Manufacturing: 'Manufacturing', 'Other Energy': 'Clean Energy', Insurance: 'InsurTech', Retailing: 'RetailTech' };

/** Finds the page for a market, country, state or city. Returns "" when there is none. */
export function finder(insights) {
  const markets = new Map(insights.markets.map((m) => [m.name, `markets/${slugOf(marketName(m.name))}`])), places = new Map();
  for (const p of insights.places) places.set(p.kind === 'city' ? p.name.replace(/ City$/, '') : p.name, p.kind === 'city' && places.has(p.name.replace(/ City$/, '')) ? places.get(p.name.replace(/ City$/, '')) : `places/${p.slug}`);
  const states = new Map(insights.places.filter((p) => p.kind === 'state').map((p) => [p.name.replace(/ State$/, ''), `places/${p.slug}`])), cities = new Map(insights.places.filter((p) => p.kind === 'city').flatMap((p) => [[p.name, `places/${p.slug}`], [p.name.replace(/ City$/, ''), `places/${p.slug}`]]));
  const countries = new Map(insights.places.filter((p) => p.kind === 'country').map((p) => [p.name, `places/${p.slug}`]));
  return {
    market: (name) => markets.get(name) ?? '', sec: (industry) => markets.get(SEC[industry]) ?? '',
    country: (name) => countries.get(name) ?? '',
    /** "San Francisco, California" or "London, United Kingdom" */
    city: (label) => { const [city, area] = label.split(', '), path = cities.get(city); return path && insights.places.some((p) => p.kind === 'city' && `places/${p.slug}` === path && p.inside === area) ? path : ''; },
    /** Every page for an address, smallest place first. */
    address: (text) => { const [city, ...rest] = text.split(', '); return [cities.get(city) && insights.places.find((p) => `places/${p.slug}` === cities.get(city) && rest.includes(p.inside)), ...rest.map((name) => insights.places.find((p) => p.kind !== 'city' && p.name.replace(/ State$/, '') === name))].filter(Boolean); },
    states,
  };
}

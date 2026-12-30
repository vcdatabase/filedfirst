// Turns other currencies into US dollars with the European Central Bank's published rates around the date of the raise.
import { DAYS } from './rates-saved.js';

export const ECB = 'https://www.ecb.europa.eu/stats/eurofxref/eurofxref-daily.xml';
export const savedRates = () => DAYS;

/** Reads the ECB's daily file: <Cube time="2026-12-29"><Cube currency="USD" rate="1.07"/>... */
export function readEcb(text) {
  const date = text.match(/<Cube\s+time=['"](\d{4}-\d\d-\d\d)['"]/)?.[1];
  const rates = Object.fromEntries([...text.matchAll(/currency=['"]([A-Z]{3})['"]\s+rate=['"]([\d.]+)['"]/g)].map((m) => [m[1], Number(m[2])]));
  if (!date || !rates.USD) throw new Error('The exchange rate file has changed');
  return { date, ...rates };
}

export function createRates(days) {
  const lines = new Map();
  /** Dollars for one unit on each published day, oldest first. */
  const line = (code) => {
    if (!lines.has(code)) lines.set(code, days.filter((day) => day.USD && (code === 'EUR' || day[code])).map((day) => ({ at: Date.parse(day.date), usd: day.USD / (code === 'EUR' ? 1 : day[code]) })).sort((a, b) => a.at - b.at));
    return lines.get(code);
  };
  /** Between two published days the rate is read off the straight line between them. An unknown currency gives null, never a guess. */
  return function usdFor(code, date) {
    if (code === 'USD') return 1;
    const points = line(code), at = Date.parse(date);
    if (!points.length) return null;
    const next = points.findIndex((point) => point.at >= at);
    if (next === 0 || Number.isNaN(at)) return points[0].usd;
    if (next < 0) return points.at(-1).usd;
    const [a, b] = [points[next - 1], points[next]];
    return a.usd + ((b.usd - a.usd) * (at - a.at)) / (b.at - a.at);
  };
}

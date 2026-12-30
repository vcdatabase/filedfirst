// Says which filings were announced after all: by ProjectStartups' own records, or by a link the owner added to store/news.json.
import { nameKey } from './names.js';

const NEAR = 75, days = (a, b) => Math.abs(Date.parse(a) - Date.parse(b)) / 864e5;

/** known: [[name, day, link]]. A raise counts as announced when the same company announced one within 75 days of the first money or the filing. An older one is only mentioned. */
export function withNews(records, known) {
  const all = new Map();
  for (const [name, date, url] of known) all.set(nameKey(name), [...(all.get(nameKey(name)) ?? []), { date, url }]);
  return records.map((r) => {
    const found = [...(all.get(nameKey(r.name)) ?? [])].sort((a, b) => b.date.localeCompare(a.date));
    if (r.announcement || !found.length) return r;
    const near = found.find((x) => days(x.date, r.date) <= NEAR || (r.firstSale && days(x.date, r.firstSale) <= NEAR));
    return near ? { ...r, announcement: near.url, announcedOn: near.date } : { ...r, earlier: found[0] };
  });
}

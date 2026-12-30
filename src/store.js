// The published record: one line per filing in store/filings.jsonl, so it is easy to read and correct on GitHub.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { headquarters } from './judge.js';
import { folderPath } from './paths.js';
import { publicUrl } from './sec.js';

export function readStore(file) {
  if (!existsSync(file)) return new Map();
  return new Map(readFileSync(file, 'utf8').split('\n').filter(Boolean).map((line, i) => {
    try {
      const record = JSON.parse(line);
      return [record.id, record];
    } catch {
      throw new Error(`Line ${i + 1} of ${file} is not valid. Undo the last edit to it.`);
    }
  }));
}

export function writeStore(file, store) {
  mkdirSync(dirname(file), { recursive: true });
  const lines = [...store.values()].sort((a, b) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id)).map((record) => JSON.stringify(record));
  writeFileSync(file, lines.join('\n') + '\n');
}

/** What the website needs. The names of people in the filing are left out on purpose. */
const toRecord = (entry, deal, looked) => ({
  id: entry.id, answer: entry.answer, reason: entry.reason, date: entry.listed ?? entry.filed, name: entry.filing.name,
  raised: entry.filing.sold, offered: entry.filing.offered, place: headquarters(entry.filing), region: entry.filing.regionName, industry: entry.filing.industry,
  firstSale: entry.filing.firstSale, url: publicUrl(folderPath(entry)),
  // Added only when the announcement and the filing agree, or the website was proved to be theirs.
  ...(deal?.row.startup_website && { website: deal.row.startup_website }),
  ...(deal?.row.startup_description && { about: deal.row.startup_description }),
  ...(deal?.row.sector && { markets: deal.row.sector.split(', ') }),
  ...(looked && { looked }), // the last day we searched for an announcement
  ...(deal?.status === 'Confirmed' && { round: deal.row.funding_round, investors: deal.row.investors, announcement: deal.row.press_release_url }),
});

/** What we once knew about a company stays when a source is offline today. */
const keep = (before, record) => {
  for (const key of ['website', 'about', 'markets']) if (before?.[key]) record[key] = before[key];
  if (!record.looked && before?.looked) record.looked = before.looked;
  return record;
};

/**
 * Adds newly judged filings.
 * - A filing the owner marked "checked": true is never changed.
 * - REVIEW turns into YES by itself only when an announcement confirms the raise. Otherwise the second filing that caused
 *   the doubt may simply be outside this run's dates.
 */
export function mergeStore(store, judged, deals = [], looked = '') {
  const byFiling = new Map(deals.filter((deal) => deal.entry).map((deal) => [deal.entry.id, deal]));
  for (const entry of judged) {
    const before = store.get(entry.id);
    if (before?.checked) continue;
    const deal = byFiling.get(entry.id);
    if (before?.announcement && deal?.status !== 'Confirmed' && entry.answer !== 'NO') continue; // confirmed earlier; a source that is offline today changes nothing
    const answer = deal ? (deal.tab === 'Funding' ? 'YES' : 'REVIEW') : entry.answer;
    if (answer === 'NO') store.delete(entry.id);
    else if (!(before?.answer === 'REVIEW' && answer === 'YES' && deal?.status !== 'Confirmed')) store.set(entry.id, keep(before, toRecord({ ...entry, answer, reason: deal?.reason ?? entry.reason }, deal, looked)));
  }
  return store;
}

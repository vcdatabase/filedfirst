// Which days we can vouch for. A client is told about every day that is missing, so this must never be optimistic.
import { addDays } from './intel/clean.js';

const weekend = (day) => [0, 6].includes(new Date(`${day}T00:00:00Z`).getUTCDay());

/**
 * The days one run cannot vouch for. The next run goes back for them.
 * dates: newest first, as New York counts them. noList: days without an SEC list. unread: days whose list failed. waiting: filings that failed.
 */
export function openDays({ dates, noList = [], unread = [], waiting = [] }) {
  const open = new Set([...unread, ...waiting.filter((filing) => (filing.tries ?? 0) < 3).map((filing) => filing.listed)]);
  if (noList.includes(dates[0]) && !weekend(dates[0])) open.add(dates[0]); // today's list comes out at about 10 pm in New York
  return [...open].filter((day) => dates.includes(day)).sort();
}

/** The last day a run really covered, or "" when there is none. */
export function lastCovered(run) {
  for (let day = run?.to; day && day >= run.from; day = addDays(day, -1)) if (!run.missed?.includes(day)) return day;
  return '';
}

/** Days nobody has collected yet. The main sheet counts as complete up to its last raise; after that, only the scraper's runs count. */
export function missingDays(db, from, to) {
  const lastInSheet = db.raises.filter((r) => r.origin === 'sheet').reduce((last, r) => (r.date > last ? r.date : last), ''), missing = [];
  for (let day = from; day <= to; day = addDays(day, 1)) if (day > lastInSheet && !db.runs.some((run) => run.from <= day && day <= run.to && !run.missed?.includes(day))) missing.push(day);
  return missing;
}

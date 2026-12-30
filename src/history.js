// What the SEC already has on file for a company: earlier raises, and names it used before.
export const historyPath = (cik) => `/submissions/CIK${String(Number(cik)).padStart(10, '0')}.json`;
export const isHistory = (text) => text.startsWith('{') && text.includes('"filings"');

/** `id` is the filing being looked at. Updates (D/A) are not new raises. */
export function readHistory(text, { id, filed }) {
  const data = JSON.parse(text), { accessionNumber = [], filingDate = [], form = [] } = data.filings?.recent ?? {};
  const raises = form.map((kind, i) => ({ kind, id: accessionNumber[i], date: filingDate[i] })).filter((f) => f.kind === 'D' && f.id !== id && f.date <= filed).map(({ id: earlier, date }) => ({ id: earlier, date }));
  return {
    earlier: raises, // newest first, as the SEC lists them
    formerNames: [...new Set((data.formerNames ?? []).map((n) => n.name).filter((name) => name && name !== data.name))],
    tickers: data.tickers ?? [],
    complete: !(data.filings?.files ?? []).length, // very old filings are in extra files that are not read
  };
}

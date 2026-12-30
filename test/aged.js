/** The example filings are from 28 December 2026. The pretend SEC moves their dates along, so that they are as old today as they were then. */
export const aged = (xml, today) => {
  const moved = Date.parse(today) - Date.parse('2026-12-28');
  return xml.replace(/\b20\d\d-\d\d-\d\d\b/g, (day) => new Date(Date.parse(day) + moved).toISOString().slice(0, 10));
};

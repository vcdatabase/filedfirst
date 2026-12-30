// Measures how often the tool is right, from the owner's own checks against the source. No number is shown before it means something.
const ENOUGH = 30;

/** The range the true rate is in, 19 times out of 20 (Wilson's formula, which stays honest with few checks). */
export function range(right, total) {
  if (!total) return [0, 1];
  const z = 1.96, p = right / total, base = 1 + (z * z) / total, middle = p + (z * z) / (2 * total), spread = z * Math.sqrt((p * (1 - p)) / total + (z * z) / (4 * total * total));
  return [Math.max(0, (middle - spread) / base), Math.min(1, (middle + spread) / base)];
}

export function accuracy(checks) {
  const counted = checks.filter((c) => c.answer === 'right' || c.answer === 'wrong'), right = counted.filter((c) => c.answer === 'right').length, total = counted.length;
  const columns = {};
  for (const c of counted) {
    columns[c.column] ??= { right: 0, total: 0 };
    columns[c.column].total++;
    if (c.answer === 'right') columns[c.column].right++;
  }
  const [low, high] = range(right, total), pct = (n) => `${Math.round(n * 100)}%`;
  return {
    total, right, enough: total >= ENOUGH, low, high, columns,
    note: total >= ENOUGH ? `${right} of ${total} checked facts were right (${pct(right / total)}). With this many checks, the true rate is between ${pct(low)} and ${pct(high)}.` : `${total} of ${ENOUGH} checks done. After ${ENOUGH} you get an accuracy figure you can show clients.`,
  };
}

const COLUMNS = { funding_amount: 'Amount', funding_round: 'Round', investors: 'Investor', lead_investor: 'Lead investor', headquarters: 'Headquarters', announcement_date: 'Date', startup_website: 'Website', amount_filed_usd: 'Amount filed with the SEC', startup_description: 'Description', startup_linkedin_url: 'LinkedIn', founded_year: 'Founded', careers_url: 'Careers page' };
/** Picks random facts that have a source and were not checked before. random: a function like Math.random. */
export function pickChecks(db, count, random = Math.random) {
  const done = new Set(db.checks.map((c) => `${c.raiseId}|${c.column}|${c.value}`)), all = [];
  for (const raise of db.raises) {
    if (raise.decision !== 'yes' || raise.origin === 'sheet') continue;
    for (const e of raise.evidence ?? []) if (COLUMNS[e.column] && /^https?:/.test(e.url) && !done.has(`${raise.id}|${e.column}|${e.value}`)) all.push({ raiseId: raise.id, company: raise.name, column: e.column, label: COLUMNS[e.column], value: e.value, text: e.text, url: e.url });
  }
  for (let i = all.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [all[i], all[j]] = [all[j], all[i]]; }
  return all.slice(0, count);
}

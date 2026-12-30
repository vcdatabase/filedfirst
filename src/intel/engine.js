// Keeps the prepared raises ready for the panel and the briefs. Rebuilt only after something changes.
import { nameKey } from '../names.js';
import { prepare } from './clean.js';
import { createRates, savedRates } from './rates.js';
import { normal, signals } from './signals.js';

export const isUsable = (raise) => raise.decision === 'yes'; // clients only ever see raises the owner approved

export function createEngine(db) {
  let ready = null;
  const firmNames = () => new Map(db.firms.map((firm) => [firm.id, firm]));

  function build() {
    const firms = firmNames(), usdFor = createRates([...savedRates(), ...(db.settings.rates ?? [])]), byName = new Map();
    for (const firm of db.firms) if (!byName.has(nameKey(firm.name))) byName.set(nameKey(firm.name), firm);
    const firmOf = (name) => {
      const key = nameKey(name), firm = firms.get(db.names[key]) ?? byName.get(key);
      return firm ? { id: firm.id, name: firm.name, website: firm.website, linkedin: firm.linkedin, listed: true } : { id: key, name, listed: false };
    };
    const raises = db.raises.map((raise) => prepare(raise, { usdFor, firmOf })), usable = raises.filter(isUsable), byCompany = new Map();
    for (const raise of usable) byCompany.set(raise.company, [...(byCompany.get(raise.company) ?? []), raise]);
    return { raises, usable, byId: new Map(raises.map((r) => [r.id, r])), byCompany, usual: normal(usable), firmOf, usdFor };
  }

  const get = () => (ready ??= build());
  return {
    get, changed: () => { ready = null; },
    score(raise, today) {
      const { usual, byCompany } = get();
      return signals(raise, { today, usual, earlier: (byCompany.get(raise.company) ?? []).filter((r) => r.id !== raise.id) });
    },
  };
}

// Your own list of investors, and the ways their names are written. No files and no web here, so the online panel can use it too.
import { nameKey } from './names.js';

export function readCsv(text) {
  const rows = [[]];
  let cell = '', quoted = false;
  for (let i = text.charCodeAt(0) === 0xfeff ? 1 : 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') cell += text[++i];
      else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') { rows.at(-1).push(cell); cell = ''; }
    else if (c === '\n') { rows.at(-1).push(cell.replace(/\r$/, '')); cell = ''; rows.push([]); }
    else cell += c;
  }
  rows.at(-1).push(cell);
  return rows.filter((row) => row.some(Boolean));
}

/** firms: [{ id, name, website, linkedin }]. names: ways a name is written -> firm id. */
export function makeList(firms, names = {}) {
  const byKey = new Map(), byShort = new Map(), byId = new Map(firms.map((firm) => [firm.id, firm]));
  for (const firm of firms) {
    const key = nameKey(firm.name);
    if (!key) continue;
    if (!byKey.has(key)) byKey.set(key, firm);
    const short = shortFirm(key);
    byShort.set(short, [...(byShort.get(short) ?? []), firm]);
  }
  for (const [key, id] of Object.entries(names)) if (byId.has(id) && !byKey.has(key)) byKey.set(key, byId.get(id));
  return { byKey, byShort, size: byId.size || byKey.size, known: new Set([...byKey.keys()].filter((key) => key.includes(' and '))) };
}

const shortFirm = (name) => nameKey(name).replace(/(?:\s(?:ventures?|capital|partners?|vc|funds?|investments?|management|group|ventures? partners|venture capital))+$/, '');

export function findInMyList(name, mine) {
  const exact = mine.byKey.get(nameKey(name));
  if (exact) return { firm: exact, match: 'In your list' };
  const close = mine.byShort.get(shortFirm(name)) ?? [];
  // "MVM" may be "MVM Partners", or not. A person should look, so nothing is filled in from it.
  if (close.length) return { firm: null, match: `Maybe in your list as: ${close.slice(0, 3).map((firm) => firm.name).join(' / ')}` };
  return { firm: null, match: mine.size ? 'New: not in your list' : '' };
}

// Links a company's outside directors to the venture firms they work for, using your private list of partners.
// A board seat shows who backs the company. It does not prove that the firm put money into this round, and it is labelled that way.
import { nameKey, plain } from './names.js';

const SHORT = Object.fromEntries('matt:matthew mike:michael chris:christopher dan:daniel dave:david rob:robert bob:robert bill:william will:william jim:james joe:joseph tom:thomas tony:anthony steve:steven stephen:steven andy:andrew ben:benjamin alex:alexander nick:nicholas greg:gregory jeff:jeffrey ken:kenneth rick:richard rich:richard ed:edward sam:samuel tim:timothy pat:patrick josh:joshua zach:zachary zack:zachary jon:jonathan ron:ronald don:donald larry:lawrence charlie:charles kate:katherine liz:elizabeth jen:jennifer jenny:jennifer becky:rebecca'.split(' ').map((pair) => pair.split(':')));
const TITLES = /\b(?:jr|sr|ii|iii|iv|phd|ph d|md|m d|dr|esq|cfa|mba)\b/g;

/** "Whitby-Smith" stays one name, so it never matches "Smith". */
export function personKey(name) {
  const words = plain(String(name).replace(/\(.*?\)/g, ' ').replace(/[-‑]/g, '')).replace(TITLES, ' ').split(' ').filter(Boolean);
  if (words.length < 2) return null;
  const first = SHORT[words[0]] ?? words[0];
  return { key: `${first} ${words.at(-1)}`, first, last: words.at(-1), middle: words.slice(1, -1).map((word) => word[0]).join('') };
}

/** people: [{ name, firm, website, title, source }] */
export function indexPeople(people) {
  const byKey = new Map(), firsts = new Map(), lasts = new Map();
  for (const person of people) {
    const id = personKey(person.name);
    if (!id) continue;
    byKey.set(id.key, [...(byKey.get(id.key) ?? []), { ...person, id }]);
    firsts.set(id.first, (firsts.get(id.first) ?? 0) + 1);
    lasts.set(id.last, (lasts.get(id.last) ?? 0) + 1);
  }
  const total = people.length;
  // How many people with this name we would expect by chance. "Robert Smith" is common; "Ines Falkenrath" is not.
  const byChance = ({ first, last }) => ((firsts.get(first) ?? 0) * (lasts.get(last) ?? 0)) / (total || 1);
  return { byKey, byChance, size: total };
}

const TOO_COMMON = 0.05;
/** people in a filing look like "Ann Lee (Director)" or "Bo Chan (Executive Officer, Director)". Founders and managers are left out. */
export function boardLinks(filedPeople, index) {
  const links = [];
  for (const entry of filedPeople) {
    const [, name, roles] = entry.match(/^(.*?)\s*\(([^()]*)\)$/) ?? [];
    if (!name || !/director/i.test(roles) || /executive officer|promoter/i.test(roles)) continue;
    const id = personKey(name);
    const same = (id ? index.byKey.get(id.key) ?? [] : []).filter((person) => !id.middle || !person.id.middle || id.middle[0] === person.id.middle[0]);
    const firms = [...new Map(same.map((person) => [nameKey(person.firm), person])).values()];
    if (!firms.length) continue;
    const doubt = firms.length > 1 ? 'People with this name work at more than one firm' : index.byChance(id) > TOO_COMMON ? 'This is a common name, so it may be someone else' : '';
    for (const person of firms) links.push({ person: name, firm: person.firm, website: person.website, title: person.title, source: person.source, sure: !doubt, doubt });
  }
  return links;
}

// Finds each investor: first in your own list, then on the web. Then asks the investor's own site whether it names the startup.
import { existsSync, readFileSync } from 'node:fs';
import { firstSentences, ownLink } from './extract.js';
import { readHtml } from './html.js';
import { findInMyList, makeList, readCsv } from './mylist.js';
import { FIRM_WORDS, domainGuesses, nameKey, plain, shortKey } from './names.js';
import { readDetails } from './site.js';

/** A list saved from Google Sheets as a CSV file, for use without the private database. */
export function readMyList(file) {
  if (!existsSync(file)) return makeList([]);
  const [head, ...rows] = readCsv(readFileSync(file, 'utf8'));
  const at = (...names) => head.findIndex((title) => names.includes(plain(title)));
  const name = at('title', 'name', 'firm', 'firm name', 'investor'), site = at('website', 'site', 'url'), linkedin = at('linkedin', 'linkedin url');
  if (name < 0) throw new Error(`${file} needs a column called Title or Name`);
  return makeList(rows.map((row, i) => ({ id: i, name: row[name]?.trim(), website: row[site]?.trim() ?? '', linkedin: row[linkedin]?.trim() ?? '' })));
}

const ENDINGS = ['com', 'vc', 'co', 'capital', 'ventures', 'io', 'fund', 'partners', 'ai'];
const INVESTS = /\b(?:portfolio|invest(?:s|ed|ing|ment|ments|or|ors)?|venture capital|seed stage|early stage|founders|limited partners)\b/i;
const readPage = async (web, url) => {
  const { url: real, text } = await web.get(url, { days: 30 });
  return { ...readHtml(text, real), url: real };
};

async function findSite(web, name, links) {
  const linked = ownLink(links, name);
  if (linked) return { url: linked, proof: 'Linked in the announcement' };
  if (!FIRM_WORDS.test(name)) return { url: '', proof: '' }; // may be a person, so no guessing
  const key = nameKey(name);
  for (const host of domainGuesses(name, ENDINGS).slice(0, 26)) {
    if (!(await web.exists(host))) continue;
    try {
      const page = await readPage(web, `https://${host}/`);
      const label = ` ${plain(`${page.title} ${page.meta['og:site_name'] ?? ''}`)} `;
      const text = page.lines.map((line) => line.text).join(' ');
      if (label.includes(` ${key} `) && INVESTS.test(`${text} ${page.meta.description ?? ''}`)) return { url: new URL(page.url).origin + '/', proof: 'The site carries this name and says it invests' };
    } catch { /* try the next address */ }
  }
  return { url: '', proof: '' };
}

/** Looks for the startup's name on the investor's home and portfolio pages. Not finding it proves nothing. */
export async function namesStartup(web, website, startup) {
  const name = startup.trim();
  if (nameKey(name).length < 4) return '';
  const seen = (page) => {
    const pattern = new RegExp(`(?<![\\p{L}\\d])${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\d])`, 'u');
    return [...page.lines.map((line) => line.text), ...page.images, ...page.links.map((link) => link.text)].some((text) => pattern.test(text));
  };
  try {
    const home = await readPage(web, website);
    if (seen(home)) return home.url;
    const lists = [...new Set(home.links.filter((link) => new URL(link.url).hostname.replace(/^www\./, '') === new URL(home.url).hostname.replace(/^www\./, '') && /^\/(?:[\w-]+\/)?(?:our-)?(?:portfolio|companies|investments|news|portfolio-companies)\/?$/i.test(new URL(link.url).pathname)).map((link) => link.url.split('#')[0]))].slice(0, 3);
    for (const url of lists) {
      const page = await readPage(web, url);
      if (seen(page)) return page.url;
    }
  } catch { /* the investor's site cannot be read */ }
  return '';
}

export async function readInvestor(web, name, { mine, links = [] }) {
  const { firm, match } = findInMyList(name, mine);
  const result = { name: firm?.name ?? name, match, website: firm?.website ?? '', linkedin: firm?.linkedin ?? '', about: '', proof: firm ? 'Your own list' : '', type: '' };
  if (!result.website) {
    const site = await findSite(web, name, links);
    Object.assign(result, { website: site.url, proof: site.proof });
  }
  if (result.website && (!result.linkedin || !firm)) {
    try {
      const details = readDetails([await readPage(web, result.website)], name);
      result.linkedin ||= details.linkedin;
      result.about = firstSentences(details.description);
    } catch { /* keep what we have */ }
  }
  result.type = FIRM_WORDS.test(result.name) || result.website ? 'Firm' : /^[A-Z][\p{L}'-]+ (?:[A-Z]\.? )?[A-Z][\p{L}'-]+$/u.test(name) ? 'Person or firm: not clear' : 'Not clear';
  return result;
}

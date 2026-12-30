// Finds a company's own website, proves that it is the right company, and reads its details.
import { firstSentences, readAnnouncement } from './extract.js';
import { findJobBoard } from './hiring.js';
import { readHtml } from './html.js';
import { domainGuesses, legalKey, nameKey, plain, shortKey, withoutSuffix } from './names.js';
import { findDate } from './values.js';
import { verdict } from './verdict.js';

const ENDINGS = ['com', 'ai', 'io', 'co', 'net', 'app', 'dev', 'tech', 'bio', 'health', 'energy', 'org', 'run', 'xyz'];
const PARKED = /\b(?:domain (?:name )?(?:is |may be )?for sale|buy this domain|domain has expired|parked (?:free|domain)|hugedomains|this domain is registered)\b/i;
const PROOF_PAGES = /\b(?:about|team|company|contact|leadership|people|founders|our story|privacy|terms|legal|imprint)\b/i;
const hostOf = (url) => new URL(url).hostname.replace(/^www\./, '');

const allText = (page) => plain([page.title, page.meta['og:site_name'], page.meta.description, ...page.lines.map((line) => line.text)].join(' \n '));
const has = (text, phrase) => phrase.length > 2 && ` ${text} `.includes(` ${phrase} `);

/** who: { name, people: ['Ann Lee'], city, region }. Returns the proof in words, or ''. */
export function proves(page, who) {
  const text = allText(page);
  const legal = legalKey(who.name);
  if (legal !== nameKey(who.name) && has(legalKey(text), legal)) return `The site names "${who.name}"`;
  const person = (who.people ?? []).find((name) => has(text, plain(name)) || (name.split(' ').length > 2 && has(text, plain(`${name.split(' ')[0]} ${name.split(' ').at(-1)}`))));
  const core = shortKey(who.name);
  const named = has(plain(`${page.title} ${page.meta['og:site_name'] ?? ''} ${page.headings.map((h) => h.text).join(' ')}`), core) || has(text, nameKey(who.name));
  if (person && named) return `The site names ${person}, who is in the filing`;
  if (named && who.city && has(text, plain(who.city)) && (has(text, plain(who.region)) || has(text, plain(`${who.city} ${who.regionCode ?? ''}`)))) return `The site names the company and ${who.city}`;
  return '';
}

const readPage = async (web, url, days = 30) => {
  const { url: real, text } = await web.get(url, { days });
  return { ...readHtml(text, real), url: real };
};

/** Follows a few pages such as About, Team and Privacy, where legal names and people appear. */
async function nearbyPages(web, home, limit = 5) {
  const links = [...new Map(home.links.filter((link) => hostOf(link.url) === hostOf(home.url) && PROOF_PAGES.test(`${link.text} ${new URL(link.url).pathname.replace(/[-_/]/g, ' ')}`)).map((link) => [link.url.split('#')[0], link])).keys()]
    .filter((url) => url !== home.url).slice(0, limit);
  const pages = [];
  for (const url of links) {
    try { pages.push(await readPage(web, url)); } catch { /* one missing page is not a problem */ }
  }
  return pages;
}

export async function findWebsite(web, who, hint = '') {
  const tried = [];
  if (hint) {
    // The company's own announcement links here, which is proof in itself.
    try {
      const home = await readPage(web, hint);
      return { url: new URL(home.url).origin + '/', proof: 'Linked in the company\'s own announcement', home, tried };
    } catch (error) {
      return { url: hint, proof: 'Linked in the company\'s own announcement', home: null, tried: [`${hostOf(hint)} (${error.message})`] };
    }
  }
  const guesses = domainGuesses(who.name, ENDINGS);
  const live = [];
  for (let i = 0; i < guesses.length; i += 12) live.push(...(await Promise.all(guesses.slice(i, i + 12).map(async (host) => ((await web.exists(host)) ? host : null)))).filter(Boolean));
  const seen = new Set();
  for (const host of live.slice(0, 14)) {
    try {
      const home = await readPage(web, `https://${host}/`);
      if (seen.has(hostOf(home.url))) continue;
      seen.add(hostOf(home.url));
      if (PARKED.test(home.lines.slice(0, 40).map((line) => line.text).join(' '))) continue;
      const core = shortKey(who.name);
      if (!has(allText(home), core) && !hostOf(home.url).includes(core.replaceAll(' ', ''))) continue;
      let proof = proves(home, who);
      if (!proof) for (const page of await nearbyPages(web, home)) if ((proof = proves(page, who))) break;
      if (proof) return { url: new URL(home.url).origin + '/', proof, home, tried };
      tried.push(`${hostOf(home.url)} (nothing on it proves it is this company)`);
    } catch (error) {
      tried.push(`${host} (${error.message})`);
    }
  }
  return { url: '', proof: '', home: null, tried };
}

const JOBS_HOST = /(?:greenhouse\.io|lever\.co|ashbyhq\.com|workable\.com|breezy\.hr|bamboohr\.com|recruitee\.com|teamtailor\.com|personio\.(?:com|de)|smartrecruiters\.com|rippling\.com|gusto\.com|wellfound\.com|welcometothejungle\.com|workatastartup\.com|notion\.(?:so|site)|myworkdayjobs\.com)$/;

export function readDetails(pages, name) {
  const [home] = pages, links = pages.flatMap((page) => page.links);
  const proof = {};
  const core = shortKey(name).replaceAll(' ', '');

  const slugs = [...new Set(links.map((link) => link.url.match(/linkedin\.com\/(company|showcase|school)\/([^/?#]+)/i)).filter((m) => m?.[1] === 'company').map((m) => decodeURIComponent(m[2]).toLowerCase()))];
  const slug = slugs.length === 1 ? slugs[0] : slugs.find((s) => s.replace(/[^a-z0-9]/g, '').includes(core));

  const job = links.find((link) => {
    const url = new URL(link.url), own = hostOf(link.url).endsWith(hostOf(home.url));
    return /^(?:careers?|jobs|join (?:us|our team|the team)|we.?re hiring|open (?:roles|positions)|work (?:with|at) .{1,30})\b/i.test(link.text) && url.pathname + url.hostname !== new URL(home.url).pathname + new URL(home.url).hostname && (own || JOBS_HOST.test(url.hostname));
  }) ?? links.find((link) => hostOf(link.url).endsWith(hostOf(home.url)) && /^\/(?:[\w-]+\/)?(?:careers?|jobs)\/?$/i.test(new URL(link.url).pathname));

  let founded = '';
  for (const page of pages) {
    const data = page.data.find((item) => /Organization|Corporation/i.test([item?.['@type']].flat().join(' ')) && /^(?:19|20)\d\d/.test(item.foundingDate ?? ''));
    if (data) [founded, proof.founded] = [Number(String(data.foundingDate).slice(0, 4)), [`foundingDate: ${data.foundingDate}`, page.url]];
    for (const line of founded ? [] : page.lines) {
      const m = line.text.match(/\b(?:founded|established|started|launched|incorporated)\s+(?:the company\s+)?in\s+(?:\w+\s+)?((?:19|20)\d\d)\b/i);
      const about = m && line.text.slice(Math.max(0, m.index - 80), m.index);
      if (m && (new RegExp(`\\b(?:we|our company|the company|${plain(withoutSuffix(name)).replace(/ /g, '\\W+')})\\b`, 'i').test(about) || m.index < 3)) {
        [founded, proof.founded] = [Number(m[1]), [line.text.slice(0, 300), page.url]];
        break;
      }
    }
    if (founded) break;
  }
  const description = [home.meta.description, home.meta['og:description']].find((text) => text && text.length >= 40 && !/\b(?:framer|webflow|wix|squarespace|just another wordpress|cookies?)\b/i.test(text)) ?? '';
  if (description) proof.description = [description, home.url];
  if (slug) proof.linkedin = ['Link on the company\'s website', home.url];
  if (job) proof.careers = [`Link named "${job.text}"`, home.url];
  return { description: firstSentences(description) || description.slice(0, 400), linkedin: slug ? `https://www.linkedin.com/company/${slug}/` : '', careers: job ? job.url.split('#')[0].split('?')[0] : '', founded, proof };
}

/** Everything the company's own site says, including its own funding news. */
export async function readCompany(web, who, hint) {
  const site = await findWebsite(web, who, hint);
  const result = { website: site.url, websiteProof: site.proof, tried: site.tried, description: '', linkedin: '', careers: '', founded: '', proof: {}, news: [], jobBoard: null };
  if (!site.home) return result;
  const pages = [site.home, ...(await nearbyPages(web, site.home, 4))];
  Object.assign(result, readDetails(pages, who.name));
  result.jobBoard = findJobBoard([result.careers, ...pages.flatMap((page) => page.links.map((link) => link.url))]);
  if (!result.jobBoard && result.careers) {
    try { result.jobBoard = findJobBoard([(await web.get(result.careers, { days: 7 })).text]); } catch { /* the careers page cannot be read */ }
  }

  const own = (url) => hostOf(url) === hostOf(site.home.url) || /(?:prnewswire|globenewswire|businesswire|accessnewswire)\.com$/.test(hostOf(url));
  const sections = pages.flatMap((page) => page.links).filter((link) => hostOf(link.url) === hostOf(site.home.url) && /^\/(?:[\w-]+\/)?(?:news|newsroom|press|blog|media|press-releases|announcements)\/?$/i.test(new URL(link.url).pathname));
  for (const url of [...new Set(sections.map((link) => link.url.split('#')[0]))].slice(0, 2)) {
    try { pages.push(await readPage(web, url, 3)); } catch { /* no news page */ }
  }
  const articles = [...new Map(pages.flatMap((page) => page.links).filter((link) => own(link.url) && link.text.length > 15 && verdict(link.heading || link.text.slice(0, 200)).answer !== 'NO').map((link) => [link.url, link])).values()].slice(0, 3);
  for (const link of articles) {
    try {
      const page = await readPage(web, link.url);
      const deal = readAnnouncement(page, { source: withoutSuffix(who.name) });
      if (deal.skip || (nameKey(deal.company) !== nameKey(who.name) && shortKey(deal.company) !== shortKey(who.name))) continue;
      const date = deal.date || findDate(page.lines.slice(0, 40).map((line) => line.text).join(' '));
      result.news.push({ ...deal, date, source: 'Company website', kind: 'company', url: page.url, links: undefined });
    } catch { /* an article that cannot be read is left out */ }
  }
  return result;
}

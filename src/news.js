// Finds funding announcements in free public lists and feeds, then reads each one.
import { XMLParser } from 'fast-xml-parser';
import { readAnnouncement } from './extract.js';
import { readHtml } from './html.js';
import { findDate } from './values.js';
import { worthOpening } from './verdict.js';
import { pool } from './web.js';

const list = (value) => (value === undefined ? [] : [value].flat());
const words = (value) => (typeof value === 'object' ? String(value?.['#text'] ?? '') : String(value ?? ''));
const sitemap = new XMLParser({ removeNSPrefix: true, parseTagValue: false, processEntities: true, htmlEntities: true });
const xml = new XMLParser({ ignoreAttributes: false, parseTagValue: false, processEntities: true, htmlEntities: true });

export function readFeed(text) {
  const channel = xml.parse(text)?.rss?.channel;
  if (!channel) throw new Error('This is not a news feed any more');
  return list(channel.item).map((item) => ({
    title: readHtml(words(item.title)).lines.map((line) => line.text).join(' '),
    url: words(item.link).trim(),
    date: Number.isNaN(Date.parse(words(item.pubDate))) ? '' : new Date(words(item.pubDate)).toISOString().slice(0, 10),
    tags: list(item.category).map(words),
    listed: list(item.category).some((c) => /\/rss\/(?:stock|ISIN)/i.test(c?.['@_domain'] ?? '')), // the company has a stock ticker
    source: words(item['dc:contributor']),
    content: words(item['content:encoded']),
    extra: words(item.description),
  })).filter((item) => /^https?:\/\//i.test(item.url));
}

/** A news sitemap is the list a site publishes for programs: address, headline and date of its latest articles. */
export function readNewsSitemap(text) {
  const found = sitemap.parse(text)?.urlset?.url;
  if (!found) throw new Error('This is not a news sitemap any more');
  return list(found).filter((item) => item.news?.title).map((item) => ({
    title: readHtml(words(item.news.title)).lines.map((line) => line.text).join(' '),
    url: words(item.loc).trim().replace(/([^:/])\/{2,}$/, '$1/'),
    date: words(item.news.publication_date).slice(0, 10),
    tags: words(item.news.keywords).split(',').map((tag) => tag.trim()).filter(Boolean),
    extra: '',
  })).filter((item) => /^https?:\/\//i.test(item.url));
}

/** PR Newswire shows "10:54 ET" for today and "Dec 28, 2026, 22:22 ET" for earlier days. */
export function readPrNewswire(source, today) {
  const found = new Map();
  for (const link of readHtml(source, 'https://www.prnewswire.com/').links) {
    if (!/^https:\/\/www\.prnewswire\.com\/news-releases\/[^/]+-\d{6,}\.html$/.test(link.url) || !link.heading) continue;
    const [, day, title] = link.heading.match(/^(?:(\w{3} \d{1,2}, \d{4}),\s*)?\d{1,2}:\d\d ET\s*(.+)$/) ?? [];
    if (title) found.set(link.url, { title, url: link.url, date: day ? findDate(day) : today, tags: [], extra: link.text.slice(-260) });
  }
  return [...found.values()];
}

/** Business Wire shows the date, the headline and the opening lines of each release. */
export function readBusinessWire(source) {
  const page = readHtml(source, 'https://www.businesswire.com/'), lines = page.lines.map((line) => line.text), found = new Map();
  for (const link of page.links) {
    const [, stamp] = new URL(link.url).pathname.match(/^\/news\/home\/(20\d{6})\d+\/en\//) ?? [];
    const title = link.heading || link.text;
    if (!stamp || title.length < 12) continue;
    const at = lines.indexOf(title);
    found.set(link.url, {
      title, url: link.url, tags: [],
      date: (at > 0 && findDate(lines.slice(Math.max(0, at - 3), at).join(' '))) || stamp.replace(/(\d{4})(\d\d)(\d\d)/, '$1-$2-$3'),
      extra: at >= 0 ? lines.slice(at + 1, at + 3).join(' ').slice(0, 600) : '',
    });
  }
  return [...found.values()];
}

export function readVcNewsDaily(source) {
  const found = new Map();
  for (const link of readHtml(source, 'https://vcnewsdaily.com/').links) {
    if (/^https:\/\/vcnewsdaily\.com\/[^/]+\/venture-capital-funding\/[a-z]+$/.test(link.url) && link.text.length > 12 && !/^(?:read|more|>>)/i.test(link.text)) found.set(link.url, { title: link.heading || link.text, url: link.url, date: '', tags: [], extra: 'funding' });
  }
  return [...found.values()];
}

// kind: "company" = the company's own announcement, "news" = a journalist, "copy" = a site that rewrites announcements and so proves nothing extra.
// lists: pages that go back in time. feeds: one page with the latest articles.
const PRN = 'https://www.prnewswire.com/news-releases/financial-services-latest-news', BW = 'https://www.businesswire.com/newsroom';
export const SOURCES = [
  { name: 'PR Newswire', kind: 'company', lists: ['venture-capital-list', 'financing-agreements-list'].map((list) => (page) => `${PRN}/${list}/?page=${page}&pagesize=100`), read: readPrNewswire },
  { name: 'Business Wire', kind: 'company', lists: ['industry/venture-capital', 'subject/funding'].map((list) => (page) => `${BW}/${list}?page=${page}`), pages: 12, read: readBusinessWire },
  { name: 'Tech.eu', kind: 'news', feeds: ['https://tech.eu/sitemap/news.xml'], read: readNewsSitemap, resting: true }, // it asks programs not to use its RSS feed
  { name: 'YourStory', kind: 'news', feeds: ['https://yourstory.com/feed'], read: readFeed }, // it asks programs not to use its search page
  { name: 'EU-Startups', kind: 'news', feeds: ['https://www.eu-startups.com/feed/'], read: readFeed, only: (item) => item.tags.includes('Funding') },
  { name: 'TechCrunch', kind: 'news', feeds: ['https://techcrunch.com/category/fundraising/feed/', 'https://techcrunch.com/category/startups/feed/'], read: readFeed }, // its venture feed is about funds, not startups
  { name: 'SiliconANGLE', kind: 'news', feeds: ['https://siliconangle.com/feed/'], read: readFeed },
  { name: 'The SaaS News', kind: 'copy', feeds: ['https://www.thesaasnews.com/rss/'], read: readFeed }, // the feed carries every article in full
  { name: 'AlleyWatch', kind: 'news', feeds: ['https://www.alleywatch.com/feed/'], read: readFeed },
  { name: 'VC News Daily', kind: 'copy', feeds: ['https://vcnewsdaily.com/'], read: readVcNewsDaily },
];

/** Every article the source lists since `from`. A list that fails doesn't stop the source's other lists. */
async function listArticles(web, source, { from, today }) {
  const found = new Map(), problems = [];
  const add = (items) => { for (const item of items) if (!found.has(item.url) || (item.content && !found.get(item.url).content)) found.set(item.url, item); };
  for (const address of [...(source.feeds ?? []).map((url) => () => url), ...(source.lists ?? [])]) {
    try {
      for (let page = 1; page <= (source.feeds ? 1 : source.pages ?? 5); page++) {
        const items = source.read((await web.get(address(page), { days: 0.1 })).text, today);
        if (!items.length) {
          if (page === 1) throw new Error('No articles found; the page may have changed');
          break;
        }
        add(items);
        if (items.some((item) => item.date && item.date < from)) break;
      }
    } catch (error) {
      problems.push(error.message);
    }
  }
  return { items: [...found.values()].filter((item) => !item.date || item.date >= from), problem: [...new Set(problems)].join('; ') };
}

// GlobeNewswire, Tech.eu and FinSMEs refuse programs that run on GitHub (HTTP 403, December 2026). That is respected: they are not asked there.
export async function collectNews(web, { from, today, known, log = console.log }) {
  const deals = [], skipped = [], results = [], asked = SOURCES.filter((source) => !source.resting || !process.env.GITHUB_ACTIONS);
  await pool(asked, asked.length, async (source) => {
    const { items, problem } = await listArticles(web, source, { from, today });
    const useful = items.filter((item) => {
      if (source.only && !source.only(item)) return false;
      if (!worthOpening(item.title, item.extra)) return false;
      if (item.listed) skipped.push({ source: source.name, title: item.title, url: item.url, reason: 'Company is on the stock market' });
      return !item.listed;
    });
    let read = 0, good = 0;
    await pool(useful, 4, async (item) => {
      try {
        let page;
        if (source.headlineOnly) page = { ...readHtml(''), lines: [{ text: item.title }, { text: `${item.title}. ${' '.repeat(80)}` }] };
        else page = readHtml((item.content?.length ?? 0) > 600 ? item.content : (await web.get(item.url, { days: 30 })).text, item.url);
        read++;
        const deal = readAnnouncement(page, { ...item, headlineOnly: source.headlineOnly }, known);
        const date = deal.date || item.date;
        if (deal.skip || !date) return skipped.push({ source: source.name, title: item.title, url: item.url, reason: deal.skip ?? 'No date' });
        if (date < from) return;
        good++;
        deals.push({ ...deal, date, source: source.name, kind: source.kind, url: item.url });
      } catch (error) {
        skipped.push({ source: source.name, title: item.title, url: item.url, reason: `Could not be read: ${error.message}` });
      }
    });
    results.push({ source: source.name, problem, listed: items.length, read, deals: good });
    log(`  ${source.name}: ${items.length} articles, ${good} raises${problem ? ` (${problem})` : ''}`);
  });
  return { deals, skipped, results };
}

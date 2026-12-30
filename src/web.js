// Reads public web pages politely: obeys robots.txt, one page at a time per site, keeps a copy so nothing is read twice.
import { createHash } from 'node:crypto';
import { lookup } from 'node:dns/promises';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const MOCK = process.env.WEB_BASE; // tests send every address to a pretend internet on this computer
const SPEED = Number(process.env.WAIT_SCALE ?? 1);
const GAP_MS = 1500;
const SLOWER = { 'www.businesswire.com': 10_000 }; // its robots.txt asks the programs it names to wait 10 seconds
const LONGEST_GAP = 30_000;
const MAX_BYTES = 5_000_000;
const AGENT = 'FiledFirst/1.0 (+https://vcdatabase.github.io/filedfirst/about/; reads public pages)';
const sleep = (ms) => new Promise((done) => setTimeout(done, ms * SPEED));
const DAY = 86_400_000;

export class WebError extends Error {
  constructor(message, status = 0) {
    super(message);
    this.status = status;
  }
}

/** Runs `work` on every item, a few at a time. */
export async function pool(items, size, work) {
  const queue = [...items.entries()], results = new Array(items.length);
  await Promise.all(Array.from({ length: Math.min(size, items.length) }, async () => {
    for (let next; (next = queue.shift()); ) results[next[0]] = await work(next[1], next[0]);
  }));
  return results;
}

/** The parts of robots.txt that apply to us. */
function ourGroups(robots) {
  const groups = [];
  let group = null, naming = false;
  for (const raw of robots.split(/\r?\n/)) {
    const [, key, value] = raw.replace(/#.*/, '').match(/^\s*([\w-]+)\s*:\s*(.*?)\s*$/) ?? [];
    if (!key) continue;
    const name = key.toLowerCase();
    if (name === 'user-agent') {
      if (!naming) groups.push((group = { agents: [], rules: [] }));
      group.agents.push(value.toLowerCase());
      naming = true;
    } else if (name === 'allow' || name === 'disallow') {
      naming = false;
      if (group && value) group.rules.push({ allow: name === 'allow', value });
    } else if (name === 'crawl-delay') {
      naming = false;
      if (group && Number(value) > 0) group.delay = Number(value) * 1000;
    }
  }
  const mine = groups.filter((g) => g.agents.some((agent) => agent && agent !== '*' && 'filedfirst'.startsWith(agent)));
  return mine.length ? mine : groups.filter((g) => g.agents.includes('*'));
}

export const delayIn = (robots) => Math.min(LONGEST_GAP, Math.max(0, ...ourGroups(robots).map((g) => g.delay ?? 0)));

/** The longest matching rule wins. */
export function allowedBy(robots, path) {
  const rules = ourGroups(robots).flatMap((g) => g.rules);
  const matches = ({ value }) => new RegExp('^' + value.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\\\$$/, '$')).test(path);
  const best = rules.filter(matches).sort((a, b) => b.value.length - a.value.length || Number(b.allow) - Number(a.allow))[0];
  return best ? best.allow : true;
}

/** minutes: after this time only saved pages are used, so a run always finishes. The next run continues with the rest. */
export function createWeb(folder, { minutes = Infinity } = {}) {
  const stopAt = Date.now() + minutes * 60_000, late = () => Date.now() > stopAt;
  mkdirSync(folder, { recursive: true });
  for (const file of readdirSync(folder)) if (Date.now() - statSync(join(folder, file)).mtimeMs > 30 * DAY) rmSync(join(folder, file));
  const lines = new Map(); // one waiting line per site
  const robots = new Map();
  const refused = new Map();
  const gaps = new Map(); // how long each site asks us to wait
  const count = { read: 0, copies: 0, left: 0 };

  const inLine = (host, work) => {
    const before = lines.get(host) ?? Promise.resolve();
    const mine = before.then(work);
    lines.set(host, mine.catch(() => {}).then(() => (late() ? undefined : sleep(Math.max(GAP_MS, SLOWER[host] ?? 0, gaps.get(host) ?? 0)))));
    return mine;
  };

  async function request(url) {
    const { hostname, pathname, search } = new URL(url);
    const response = await fetch(MOCK ? `${MOCK}/${hostname}${pathname}${search}` : url, {
      redirect: 'manual', signal: AbortSignal.timeout(20_000),
      headers: { 'User-Agent': AGENT, Accept: 'text/html,application/xhtml+xml,application/xml,text/xml;q=0.9,*/*;q=0.5', 'Accept-Language': 'en' },
    });
    if (response.status >= 300 && response.status < 400 && response.headers.get('location')) {
      await response.body?.cancel();
      return { to: new URL(response.headers.get('location'), url).href };
    }
    if (!response.ok) {
      await response.body?.cancel();
      throw new WebError(`HTTP ${response.status}`, response.status);
    }
    const type = response.headers.get('content-type') ?? '';
    if (type && !/html|xml|text|json/i.test(type)) {
      await response.body?.cancel();
      throw new WebError(`Not a web page (${type})`, 415);
    }
    const parts = [];
    let size = 0;
    for await (const part of response.body) {
      parts.push(part);
      if ((size += part.length) > MAX_BYTES) break;
    }
    return { text: new TextDecoder(/charset=([\w-]+)/i.exec(type)?.[1]?.toLowerCase() === 'iso-8859-1' ? 'latin1' : 'utf-8').decode(Buffer.concat(parts)) };
  }

  async function mayRead(url) {
    const { origin, hostname, pathname, search } = new URL(url);
    if (!robots.has(origin)) {
      robots.set(origin, (async () => {
        let address = origin + '/robots.txt';
        try {
          for (let hop = 0; hop < 4; hop++) {
            const answer = await inLine(hostname, () => request(address));
            if (!answer.to) {
              gaps.set(hostname, delayIn(answer.text));
              return answer.text;
            }
            address = answer.to;
          }
        } catch (error) {
          if (error.status >= 500) return 'User-agent: *\nDisallow: /'; // the usual rule: a broken robots.txt means "not now"
        }
        return '';
      })());
    }
    return allowedBy(await robots.get(origin), pathname + search);
  }

  /** Returns { url, text }. `url` is where the page really was after any redirects. */
  async function get(address, { days = 7 } = {}) {
    const file = join(folder, createHash('sha1').update(address).digest('hex') + '.json');
    if (existsSync(file) && Date.now() - statSync(file).mtimeMs < days * DAY) {
      count.copies++;
      return JSON.parse(readFileSync(file, 'utf8'));
    }
    if (late()) {
      count.left++;
      throw new WebError('Left for the next run', 408);
    }
    let url = address;
    for (let hop = 0; hop < 6; hop++) {
      const host = new URL(url).hostname;
      if (refused.has(host)) throw new WebError(refused.get(host), 403);
      if (!(await mayRead(url))) throw new WebError(`${host} asks programs not to read this page`, 451);
      let answer;
      for (let attempt = 1; !answer; attempt++) {
        try {
          answer = await inLine(host, () => { if (late()) throw new WebError('Left for the next run', 408); return request(url); });
        } catch (error) {
          if (error.status === 401 || error.status === 403) refused.set(host, `${host} refuses programs (HTTP ${error.status})`); // respected, not worked around
          if (error.status === 408 && late()) count.left++;
          const again = error.status === 429 || error.status >= 500 || (!error.status && !['ENOTFOUND', 'ECONNREFUSED'].includes(error.cause?.code));
          if (!again || attempt >= 3) throw error instanceof WebError ? error : new WebError(error.name === 'TimeoutError' ? 'Too slow to answer' : `Could not connect (${error.cause?.code ?? error.message})`);
          await sleep(3000 * 2 ** attempt);
        }
      }
      if (answer.to) {
        url = answer.to;
        continue;
      }
      count.read++;
      const page = { url, text: answer.text };
      writeFileSync(file, JSON.stringify(page));
      return page;
    }
    throw new WebError('Too many redirects');
  }

  async function exists(host) {
    if (late()) return false;
    if (MOCK) return fetch(`${MOCK}/${host}/`, { method: 'HEAD' }).then((answer) => answer.status !== 410, () => false);
    return lookup(host).then(() => true, () => false);
  }

  return { get, exists, count, refused };
}

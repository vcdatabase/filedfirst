// Tells search engines and feed readers which pages are new, after the website is published. Free, and needs no account.
// IndexNow reaches Bing, Yandex, Naver and others (not Google, which reads sitemap.xml). Run: node src/tell.js [all]
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HOME = fileURLToPath(new URL('..', import.meta.url));

/** Pages that changed since `since`, or every page. */
export const pagesToTell = (sitemap, since = '') => [...sitemap.matchAll(/<loc>([^<]+)<\/loc><lastmod>([^<]+)</g)].filter(([, , day]) => day >= since).map(([, url]) => url);

export async function tell({ config, sitemap, since, fetch = globalThis.fetch }) {
  const urlList = pagesToTell(sitemap, since), feed = `${config.url}/feed.xml`, said = [];
  const send = async (name, url, options) => { try { const r = await fetch(url, { method: 'POST', signal: AbortSignal.timeout(20_000), ...options }); said.push(`${name}: ${r.ok ? 'told' : `answered ${r.status}`}`); } catch (error) { said.push(`${name}: ${error.message}`); } };
  if (urlList.length) await send(`IndexNow, ${urlList.length} pages`, 'https://api.indexnow.org/indexnow', { headers: { 'Content-Type': 'application/json; charset=utf-8' }, body: JSON.stringify({ host: new URL(config.url).host, key: config.indexNowKey, keyLocation: `${config.url}/${config.indexNowKey}.txt`, urlList }) });
  await send('Feed readers', 'https://pubsubhubbub.appspot.com/', { headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ 'hub.mode': 'publish', 'hub.url': feed }).toString() });
  return said;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const since = process.argv[2] === 'all' ? '' : new Date(Date.now() - 3 * 864e5).toISOString().slice(0, 10);
  console.log((await tell({ config: JSON.parse(readFileSync(join(HOME, 'site.config.json'), 'utf8')), sitemap: readFileSync(join(HOME, 'dist', 'sitemap.xml'), 'utf8'), since })).join('\n'));
}

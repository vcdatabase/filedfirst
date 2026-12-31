import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { NAME, REPO, SITE, readdress } from '../src/admin/links.js';
import { build } from '../src/build-site.js';
import { insights } from '../src/insights.js';
import { parseFiling } from '../src/parse.js';
import { mergeStore, readStore, writeStore } from '../src/store.js';
import { brand, usd } from '../src/website/parts.js';
import { withNews } from '../src/told.js';
import { tell } from '../src/tell.js';
import { withSlugs } from '../src/website/raise-pages.js';

const here = fileURLToPath(new URL('.', import.meta.url));
const filing = parseFiling(readFileSync(join(here, 'filings', '000201439326000005.xml'), 'utf8'));
const entry = (id, answer, changes = {}) => ({ id, cik: '2014393', filed: '2026-12-28', listed: '2026-12-28', answer, reason: 'r', filing: { ...filing, ...changes } });
const record = (n, date, raised, extra = {}) => ({ id: `0000000001-26-${String(n).padStart(6, '0')}`, answer: 'YES', date, name: `Company ${n}`, raised, place: 'Austin, Texas, United States', region: 'TEXAS', industry: 'Other Technology', url: `https://www.sec.gov/${n}`, ...extra });
const home = (records, coverage) => {
  const root = mkdtempSync(join(tmpdir(), 'site-'));
  mkdirSync(join(root, 'store'));
  writeStore(join(root, 'store', 'filings.jsonl'), new Map(records.map((r) => [r.id, r])));
  writeFileSync(join(root, 'store', 'coverage.json'), JSON.stringify(coverage));
  return root;
};

test('publishing keeps decisions and never publishes a doubt by itself', () => {
  const store = mergeStore(new Map(), [entry('a', 'YES'), entry('b', 'REVIEW'), entry('c', 'NO')]);
  assert.deepEqual([...store.keys()], ['a', 'b']);
  mergeStore(store, [entry('a', 'REVIEW'), entry('b', 'YES')]);
  assert.deepEqual([...store.values()].map((r) => r.answer), ['REVIEW', 'REVIEW']);
  store.set('b', { ...store.get('b'), answer: 'YES', checked: true });
  mergeStore(store, [entry('b', 'NO')]);
  assert.equal(store.get('b').answer, 'YES', 'a decision made by the owner stays');
  assert.ok(!JSON.stringify([...store.values()]).includes('Ada Example'), 'no names of people');
});

test('a raise confirmed by an announcement is published with its investors and stays', () => {
  const doubt = entry('d', 'REVIEW');
  const row = { startup_website: 'https://coderabbit.ai/', funding_round: 'Series D', investors: 'A <b>Ventures', press_release_url: 'https://example.com/pr', startup_description: 'Reviews code.', sector: 'AI/ML, Developer Tools' };
  const store = mergeStore(new Map(), [doubt], [], '2026-12-29');
  mergeStore(store, [doubt], [{ entry: doubt, tab: 'Funding', status: 'Confirmed', reason: 'ok', row }], '2026-12-30');
  assert.deepEqual([store.get('d').answer, store.get('d').round, store.get('d').looked, store.get('d').markets], ['YES', 'Series D', '2026-12-30', ['AI/ML', 'Developer Tools']]);
  mergeStore(store, [doubt], [{ entry: doubt, tab: 'Review', status: 'Filed', reason: 'offline', row: {} }]);
  assert.equal(store.get('d').answer, 'YES');
  const root = home([...store.values()], { from: '2026-12-28', to: '2026-12-28' });
  build({ root, today: '2026-12-30' });
  const html = readFileSync(join(root, 'dist', 'raises', 'coderabbit', 'index.html'), 'utf8');
  assert.ok(html.includes('It names A &#60;b&#62;Ventures') && html.includes('https://example.com/pr') && html.includes('Series D') && !html.includes('No announcement found</span> We'));
});

test('what is known about a company stays when a source is offline on the next day', () => {
  const store = mergeStore(new Map(), [entry('e', 'YES')], [{ entry: entry('e', 'YES'), tab: 'Funding', status: 'Filed', reason: 'ok', row: { startup_website: 'https://coderabbit.ai/', startup_description: 'Reviews code.' } }], '2026-12-29');
  mergeStore(store, [entry('e', 'YES')], []);
  assert.deepEqual([store.get('e').website, store.get('e').about, store.get('e').looked], ['https://coderabbit.ai/', 'Reviews code.', '2026-12-29']);
});

test('the store survives a round trip and explains a broken line', () => {
  const root = home([record(1, '2026-12-28', 5e6)], {});
  assert.equal(readStore(join(root, 'store', 'filings.jsonl')).size, 1);
  writeFileSync(join(root, 'store', 'filings.jsonl'), '{"id":1}\noops\n');
  assert.throws(() => readStore(join(root, 'store', 'filings.jsonl')), /Line 2/);
});

test('names are readable, addresses never change, and amounts are rounded the same way everywhere', () => {
  assert.deepEqual(['CodeRabbit Inc.', 'EQUIDEFI LTD.', 'C5R Corp.', 'Enthos Circular Feed Technologies, Inc.', 'NASA', "O'BRIEN LABS, INC."].map(brand), ['CodeRabbit', 'Equidefi', 'C5R', 'Enthos Circular Feed Technologies', 'NASA', "O'brien Labs"]);
  assert.deepEqual([999, 1500, 999_499, 999_500, 6_195_538, 99_960_000, 999_499_999, 999_500_000, 3e9].map(usd), ['$999', '$2K', '$999K', '$1M', '$6.2M', '$100M', '$999M', '$1B', '$3B']);
  const slugs = (list) => withSlugs(list).map((r) => r.slug);
  assert.deepEqual(slugs([record(2, '2026-12-05', 1, { name: 'Acme, Inc.' }), record(1, '2026-12-01', 1, { name: 'ACME LLC' }), record(3, '2026-12-05', 1, { name: 'Acme' }), record(4, '2026-12-05', 1, { name: '2026-12' })]), ['acme-2026-12-05', 'acme', 'acme-0000000001-26-000003', '2026-12-2026-12-05']);
  assert.equal(slugs([record(5, '2026-12-05', 1, { name: '株式会社' })])[0], '0000000001-26-000005', 'a name without Latin letters');
});

test('builds every page, escapes names, hides reviews, and every link works', () => {
  const records = [record(1, '2026-12-28', 5e6, { name: '<script>alert("x")</script> & Co', markets: ['Fintech'], about: 'Sells "tax" <b>software</b>.' }), record(2, '2026-12-28', 9e6, { answer: 'REVIEW', name: 'Hidden Inc' }), record(3, '2026-11-20', 1e6), record(4, '2026-12-02', 2e6, { firstSale: '2026-11-30', offered: 5e6 })];
  for (const preview of [false, true]) {
    const root = home(records, { from: '2026-11-15', to: '2026-12-28' }), result = build({ root, today: '2026-12-30', preview }), out = result.out;
    assert.deepEqual([result.months, result.complete, result.companies, result.recent], [['2026-11'], ['2026-11'], 3, 2]);
    const pages = readdirSync(out, { recursive: true }).map((f) => f.replaceAll('\\', '/')).filter((f) => f.endsWith('.html') && !/^google\w*\.html$/.test(f)), titles = new Set();
    assert.ok(pages.length > 125, `${pages.length} pages`);
    for (const file of pages) {
      const html = readFileSync(join(out, file), 'utf8'), [, title] = /<title>([^<]+)</.exec(html), [, description] = /name="description" content="([^"]+)"/.exec(html);
      assert.ok(!html.includes('<script>alert') && !html.includes('Hidden Inc') && !/undefined|NaN|\[object|Infinity/.test(html), file);
      assert.equal(html.match(/<h1/g).length, 1, file);
      assert.ok(!titles.has(title), `${file} has the title of another page: ${title}`); titles.add(title);
      assert.ok(description.length > 25 && description.length < 260, `${file}: description of ${description.length} letters`);
      for (const [, json] of html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/g)) assert.ok(JSON.parse(json)['@graph'].length, file);
      const ids = [...html.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]);
      assert.equal(new Set(ids).size, ids.length, `${file} uses an id twice`);
      if (file === '404.html' && !preview) { assert.ok(!/(?:href|src)="(?!https?:|mailto:|#)/.test(html), 'the page for lost visitors has complete links'); continue; }
      for (const [, target] of html.matchAll(/(?:href|src|action)="((?!https?:|mailto:|#)[^"]+)"/g)) {
        const [path, hash] = target.replace(/\?.*?(?=#|$)/, '').split('#'), to = join(out, file, '..', path), found = preview || /\.[a-z0-9]+$/.test(path) ? to : join(to, 'index.html');
        assert.ok(existsSync(found), `${file} links to ${target}`);
        if (preview) assert.ok(/\.[a-z0-9]+$/.test(path), `${file}: ${target} needs a folder page`);
        if (hash) assert.ok(readFileSync(found, 'utf8').includes(` id="${hash}"`), `${file} links to ${target}`);
      }
    }
    const search = JSON.parse(readFileSync(join(out, 'search.json'), 'utf8'));
    assert.ok(search.length > 200 && !JSON.stringify(search).includes('Hidden Inc'));
    for (const [, , path] of search) if (!path.startsWith('https://')) assert.ok(existsSync(join(out, path, 'index.html')), path);
    const map = readFileSync(join(out, 'sitemap.xml'), 'utf8');
    assert.ok(map.includes(`<loc>${SITE}/</loc>`) && map.includes('/raises/company-4/') && !map.includes('/search/') && !map.includes('//raises'));
    assert.match(readFileSync(join(out, 'feed.xml'), 'utf8'), /Company 4 raised \$2M/);
  }
});

test('says what a filing says, and never more', () => {
  const root = home([record(1, '2026-12-28', 5e6, { name: 'Alpha Inc.', firstSale: '2026-12-20', offered: 8e6, looked: '2026-12-29' }), record(2, '2026-12-28', 2e6, { name: 'Beta Inc.', firstSale: '', offered: 'Indefinite' }), record(3, '2026-12-28', 2e6, { name: 'Gamma Inc.', offered: 2e6 })], { from: '2026-12-28', to: '2026-12-28' });
  build({ root, today: '2026-12-30' });
  const page = (name) => readFileSync(join(root, 'dist', 'raises', name, 'index.html'), 'utf8').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
  assert.match(page('alpha'), /has raised \$5M, out of \$8M it wants to raise\. The first money came in on Dec 20, 2026\..*Still open \$3M.*last looked on Dec 29, 2026 and found no announcement/);
  assert.ok(!/out of|First money|Still open|full amount/.test(page('beta').split('Is it in the news')[0]));
  assert.match(page('gamma'), /the full amount it set out to raise/);
});

test('the admin page is only a door, and nothing private is published', () => {
  const root = home([record(1, '2026-12-28', 5e6)], { from: '2026-12-01', to: '2026-12-28' });
  mkdirSync(join(root, 'store', 'panel'));
  writeFileSync(join(root, 'store', 'panel', '2026-12-29T05-00-00.json'), '{"version":1}');
  build({ root, today: '2026-12-30' });
  const files = readdirSync(join(root, 'dist'), { recursive: true });
  assert.ok(files.filter((f) => /panel|admin|2026-12-29T/.test(f)).join() === 'admin,admin/index.html');
  assert.deepEqual(files.filter((f) => f.endsWith('.js')), ['site.js']);
});

test('writes the monthly email once and keeps your edits', () => {
  const root = home([record(1, '2026-11-20', 1.5e6), record(2, '2026-12-28', 5e6)], { from: '2026-11-01', to: '2026-12-28' });
  build({ root, today: '2026-12-30' });
  const file = join(root, 'newsletter', '2026-11.html');
  assert.match(readFileSync(file, 'utf8'), /1 startup filed a raise in November 2026/);
  assert.ok(!existsSync(join(root, 'newsletter', '2026-12.html')), 'the month is not over');
  writeFileSync(file, 'my edits');
  build({ root, today: '2026-12-30' });
  assert.equal(readFileSync(file, 'utf8'), 'my edits');
});

test('the round sizes are counted right, and few raises give no number', () => {
  const at = (i, extra) => ({ id: `x${i}`, company: `c${i}`, name: `C${i}`, date: `2026-0${1 + (i % 9)}-10`, usd: (i + 1) * 1e6, amount: `$${i + 1}M`, stage: 'Seed', sectors: ['Fintech', 'B2B'], country: 'United States', state: 'New York', city: 'New York', region: 'North America', backers: [{ id: 'a', name: 'Alder' }], ...extra });
  const list = [...Array.from({ length: 41 }, (_, i) => at(i)), at(50, { stage: 'Series A', usd: null, amount: '', sectors: ['Gaming'], city: '', state: '', country: '' })], d = insights(list), fintech = d.markets.find((m) => m.name === 'Fintech');
  assert.deepEqual([fintech.count, fintech.stated, fintech.median, fintech.low, fintech.high, fintech.usd], [41, 41, 21e6, 11e6, 31e6, 861e6]);
  assert.deepEqual(d.markets.map((m) => m.name), ['Fintech'], 'who buys is not a market, and one raise is no market');
  assert.deepEqual(d.places.map((p) => [p.name, p.slug]), [['United States', 'united-states'], ['New York', 'new-york'], ['New York City', 'new-york-city']]);
  assert.deepEqual([d.all.rounds.find((r) => r.name === 'Series A').median, d.rounds.length, d.investors[0].count, d.all.stated], [null, 6, 42, 41]);
  assert.ok(!JSON.stringify(d).includes('website') && d.all.biggest.length === 10, 'only the ten largest are named');
});

test('one address for the website, the panel and the settings', () => {
  const config = JSON.parse(readFileSync(join(here, '..', 'site.config.json'), 'utf8'));
  assert.deepEqual([SITE, NAME], [config.url, config.name]);
  const onGitHub = /^https:\/\/([\w-]+)\.github\.io\/([\w-]+)$/.exec(config.url);
  if (onGitHub) assert.equal(REPO, `https://github.com/${onGitHub[1]}/${onGitHub[2]}`);
});

test('the panel corrects addresses that were saved before the website moved', () => {
  const pages = { setup: 'pages', link: 'https://github.com/pkprojectstartups/filedfirst/settings/pages', done: '' }, own = { title: 'Call Ana', link: '#leads', done: '' };
  const db = { todos: [{ setup: 'repo', link: 'https://github.com/new?owner=pkprojectstartups&name=filedfirst', notes: 'Owner: pkprojectstartups.', done: '' }, pages, own], settings: { site: 'https://pkprojectstartups.github.io/filedfirst', name: 'Pankaj Singh' } };
  assert.equal(readdress(db, '2026-12-31'), true);
  assert.deepEqual(db.todos[0], { setup: 'repo', link: REPO, notes: '', done: '2026-12-31' });
  assert.deepEqual([pages.done, own, db.settings], ['2026-12-31', { title: 'Call Ana', link: '#leads', done: '' }, { site: SITE, name: 'Pankaj Singh' }]);
  assert.equal(readdress(db, '2027-01-05'), false, 'nothing is saved again');
});

test('search engines hear about new pages, and a refusal stops nothing', async () => {
  const sitemap = '<url><loc>https://a.b/x/</loc><lastmod>2026-12-28</lastmod></url><url><loc>https://a.b/y/</loc><lastmod>2026-11-01</lastmod></url>', sent = [];
  const said = await tell({ config: { url: 'https://a.b', indexNowKey: 'k1' }, sitemap, since: '2026-12-27', fetch: async (url, o) => { sent.push([url, o.body]); if (/pubsub/.test(url)) throw new Error('offline'); return { ok: true }; } });
  assert.deepEqual(JSON.parse(sent[0][1]), { host: 'a.b', key: 'k1', keyLocation: 'https://a.b/k1.txt', urlList: ['https://a.b/x/'] });
  assert.deepEqual(said, ['IndexNow, 1 pages: told', 'Feed readers: offline']);
});

test('a filing is not called unannounced when the announcement is known', () => {
  const r = (name, firstSale, date) => ({ name, firstSale, date }), known = [['SonoMotion', '2026-12-10', 'u1'], ['CodeRabbit', '2026-08-12', 'u2'], ['Exa', '2026-12-09', 'u3']];
  const [a, b, c] = withNews([r('Sonomotion Inc.', '2026-12-09', '2026-12-28'), r('CodeRabbit Inc.', '2026-12-16', '2026-12-28'), r('Exact Labs, Inc.', '', '2026-12-28')], known);
  assert.deepEqual([a.announcement, b.announcement, b.earlier.url, c.announcement, c.earlier], ['u1', undefined, 'u2', undefined, undefined]);
});

test('takes only recent raises and public facts from the two other sites', () => {
  const s = JSON.parse(readFileSync(join(here, '..', 'store', 'sister.json'), 'utf8'));
  assert.ok((Date.parse(s.to) - Date.parse(s.from)) / 864e5 < 31 && s.announced.length < 600 && Object.keys(s.investors).length <= 100);
  assert.ok(s.announced.every((r) => /^https:\/\/projectstartups\.com\/startups\//.test(r.url) && r.investors.length <= 3) && Object.values(s.investors).every((i) => i.rounds.length <= 10));
});

test('refuses to publish an empty site', () => {
  assert.throws(() => build({ root: home([], { from: '2026-12-28', to: '2026-12-28' }) }), /nothing in store/);
});

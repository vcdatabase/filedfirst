// The panel in Claude: where its data is kept, and the marketing texts. Every company, firm and person here is invented.
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { createApi } from '../src/admin/api.js';
import { SITE } from '../src/admin/links.js';
import { X_LIMIT, lettersOnX, listings, perDay, posts, quiet } from '../src/admin/marketing.js';
import { documentsOf, piecesOf, writeDocuments } from '../src/admin/pieces.js';
import { buildPanel, modulesOf } from '../src/admin/publish.js';
import { RULES, openCloud } from '../src/admin/ui/cloud.js';
import { createEngine } from '../src/intel/engine.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url)), TODAY = '2026-12-30';

/** Behaves like the database of a page in Claude. fail(path, value) can make a write fail. */
function database({ docs = new Map(), fail } = {}) {
  const log = [], listeners = new Set(), snap = (path) => ({ id: path.split('/').pop(), exists: docs.has(path), data: () => (docs.has(path) ? structuredClone(docs.get(path)) : undefined), metadata: { fromCache: false, hasPendingWrites: false } });
  const check = (path, even) => { const parts = path.split('/'); if (parts.length % 2 !== (even ? 0 : 1) || parts.some((p) => !/^[\w.~:@+-]+$/.test(p))) throw new TypeError(`bad path ${path}`); };
  return {
    docs, log,
    doc: (path) => {
      check(path, true);
      return {
        get: async () => { log.push(`get ${path}`); return snap(path); },
        set: async (value) => { const text = JSON.stringify(value); if (Buffer.byteLength(text) > 256 * 1024) throw { code: 'invalid_argument', message: 'too large' }; const problem = fail?.(path, value); if (problem) throw problem; log.push(`set ${path}`); docs.set(path, JSON.parse(text)); for (const l of listeners) if (l.path === path) l.next(snap(path)); },
        delete: async () => { log.push(`delete ${path}`); docs.delete(path); },
        onSnapshot: (next) => { const l = { path, next }; listeners.add(l); queueMicrotask(() => next(snap(path))); return () => listeners.delete(l); },
      };
    },
    collection: (name) => { check(name, false); const read = (n = Infinity) => ({ get: async () => ({ docs: [...docs.keys()].filter((p) => p.startsWith(`${name}/`)).slice(0, n).map(snap) }), limit: read }); return read(); },
  };
}
const many = (n) => Array.from({ length: n }, (_, i) => ({ id: `r${i}`, name: `Company ${i}`, note: `${i}`.repeat(40) }));

test('everything comes back as it was saved, whatever its size and letters', async () => {
  const store = database(), data = { raises: many(1234), clients: [], names: { 'zoë & co': 'zoe', '株式会社': 'k' }, settings: { price: '$49', list: [1, [2]] }, big: [{ text: Array.from({ length: 60_000 }, (_, i) => (i * 7919).toString(36)).join('') }] };
  assert.equal(await openCloud(store, 'a').load(), null, 'nothing is there yet');
  await openCloud(store, 'a').save(Object.keys(data), data);
  assert.deepEqual(await openCloud(store, 'b').load(), data);
  assert.ok(Math.max(...[...store.docs.values()].map((d) => JSON.stringify(d).length)) < 200_000);
});

test('a small change sends little, and old blocks are removed', async () => {
  const store = database(), data = { raises: many(1200), settings: { a: 1 } }, cloud = openCloud(store, 'a');
  await cloud.save(['raises', 'settings'], data);
  store.log.length = 0;
  const before = [...store.docs.keys()].filter((p) => p.startsWith('blocks/')).length;
  data.raises[700].name = 'Changed';
  data.raises.push({ id: 'new' });
  await cloud.save(['raises'], data);
  assert.equal(store.log.filter((l) => l.startsWith('set blocks/')).length, 2, 'one changed block and one new block');
  assert.equal(store.log.filter((l) => l.startsWith('delete blocks/')).length, 1);
  assert.equal([...store.docs.keys()].filter((p) => p.startsWith('blocks/')).length, before + 1);
  assert.deepEqual((await openCloud(store, 'b').load()).raises, data.raises);
  // Two lists with the same content share a block. Changing one must not remove it for the other.
  const same = { raises: many(3), leads: many(3) };
  await cloud.save(['raises', 'leads'], same);
  same.raises[0].name = 'x';
  await cloud.save(['raises'], same);
  assert.deepEqual((await openCloud(store, 'c').load()).leads, many(3));
});

test('when a save breaks off, the last complete version is still there', async () => {
  let broken = false;
  const store = database({ fail: (path) => broken && path === 'panel/state' && { code: 'quota_exceeded', message: 'full' } }), cloud = openCloud(store, 'a'), data = { raises: many(5) };
  await cloud.save(['raises'], data);
  broken = true;
  await assert.rejects(cloud.save(['raises'], { raises: many(9) }), /full/);
  assert.equal((await openCloud(store, 'b').load()).raises.length, 5);
  broken = false;
  await cloud.save(['raises'], { raises: many(9) });
  assert.equal((await openCloud(store, 'b').load()).raises.length, 9);
});

test('a database that is busy for a moment is asked again', async () => {
  let times = 0;
  const store = database({ fail: (path) => path.startsWith('blocks/') && times++ < 2 && { code: 'unavailable', message: 'busy' } });
  await openCloud(store, 'a').save(['raises'], { raises: many(2) });
  assert.equal((await openCloud(store, 'a').load()).raises.length, 2);
});

test('the panel that was opened last wins, and the other one stops without overwriting anything', async () => {
  const store = database(), one = openCloud(store, 'one'), two = openCloud(store, 'two');
  await one.claim();
  await one.save(['raises'], { raises: many(1) });
  let stopped = 0;
  one.watch(() => { stopped++; });
  await two.claim();
  await new Promise((done) => { setTimeout(done, 5); });
  assert.ok(stopped >= 1);
  await assert.rejects(one.save(['raises'], { raises: many(7) }), (error) => error.elsewhere === true);
  assert.equal((await two.load()).raises.length, 1);
});

test('daily results arrive in pieces, in order, and only when complete', async () => {
  const store = database(), long = 'é'.repeat(400_000), cloud = openCloud(store, 'a');
  for (const [path, value] of [...piecesOf('2026-12-30T05-00-00.json', long), ...piecesOf('2026-12-29T05-00-00.json', 'short')]) store.docs.set(path, value);
  const results = await cloud.results();
  assert.deepEqual(results.map((r) => [r.name, r.text.length]), [['2026-12-29T05-00-00.json', 5], ['2026-12-30T05-00-00.json', 400_000]]);
  store.docs.delete('inbox/2026-12-30T05-00-00-1');
  assert.deepEqual((await cloud.results()).map((r) => r.name), ['2026-12-29T05-00-00.json']);
  await cloud.forget(results[0].ids);
  assert.equal((await cloud.results()).length, 0);
});

test('finished files are kept, pages as text and spreadsheets as bytes', async () => {
  const store = database(), cloud = openCloud(store, 'a'), bytes = Uint8Array.from({ length: 300_000 }, (_, i) => (i * 31) % 256);
  await cloud.saveFile('2026-12-30-companies-fintech.html', '<p>Zoë</p>');
  await cloud.saveFile('2026-12-30-companies-fintech.xlsx', bytes);
  assert.equal(await cloud.readFile('2026-12-30-companies-fintech.html'), '<p>Zoë</p>');
  assert.deepEqual(await cloud.readFile('2026-12-30-companies-fintech.xlsx'), bytes);
  assert.equal(await cloud.readFile('nothing.html'), null);
  await cloud.erase();
  assert.deepEqual([...store.docs.keys()], []);
});

test('a prepared start is the same as what the panel writes', async () => {
  const data = { raises: many(500), settings: { name: 'P' } }, docs = await documentsOf(data);
  assert.deepEqual(await openCloud(database({ docs }), 'a').load(), data);
  const folder = mkdtempSync(join(tmpdir(), 'docs-')), list = writeDocuments(docs, folder);
  assert.equal(list.at(-1).path, 'panel/state', 'written last');
  assert.deepEqual(JSON.parse(readFileSync(list[0].file, 'utf8')), docs.get(list[0].path));
});

test('only the owner may read or write, and the page holds no private data', () => {
  assert.deepEqual(RULES, [{ path: '', read: 'owner', write: 'owner' }]);
  const out = join(mkdtempSync(join(tmpdir(), 'panel-')), 'p');
  buildPanel({ root: ROOT, out });
  const files = readdirSync(out, { recursive: true }).map((f) => f.replaceAll('\\', '/')), page = readFileSync(join(out, 'index.html'), 'utf8');
  assert.ok(page.includes('data-panel="online"') && page.includes('name="claude:search"'));
  assert.ok(!files.some((f) => /server|\/db\.js|scrape|sec\.js|web\.js|\.json|\.gz/.test(f)), files.join()); // nothing that needs a computer, and no data
  const missing = mkdtempSync(join(tmpdir(), 'mod-'));
  writeFileSync(join(missing, 'a.js'), "import { readFileSync } from 'node:fs';\n");
  assert.throws(() => modulesOf(missing, 'a.js'), /does not exist in a browser/);
});

// ---------- Marketing ----------

let n = 0;
const raise = (extra) => ({ id: `t${++n}`, origin: 'sheet', name: `Company ${n}`, website: `https://company${n}.example`, round: ['Pre-Seed', 'Seed', 'Series A', 'Series B', 'Series C'][n % 5], amount: `$${1 + (n % 30)}M`, investors: [`Investor ${n % 9}`, `Investor ${(n * 3) % 9}`], sector: n % 2 ? 'Fintech, B2B' : 'Robotics', hq: n % 3 ? 'Austin, Texas, United States' : 'London, United Kingdom', date: new Date(Date.UTC(2026, 0, 2 + (n % 355))).toISOString().slice(0, 10), about: 'Makes invoices.', press: '', status: 'Announced', decision: 'yes', ...extra });
const filed = (name, amount, extra = {}) => raise({ origin: undefined, name, amount, round: '', investors: [], status: 'Filed', needs: 'approval', decision: '', date: '2026-12-28', about: `${name} does one thing.`, ...extra });
const setup = (extra = []) => { const db = { raises: [...Array.from({ length: 600 }, () => raise({})), ...extra], firms: [], names: {}, people: [], clients: [], leads: [], sales: [], checks: [], todos: [], runs: [], briefs: [], settings: { offers: [{ name: 'One market', price: 49, monthly: true }, { name: 'File', price: 39 }] }, save: () => {}, newId: (p) => `${p}${++n}` }; return { db, engine: createEngine(db) }; };

test('posts use only what is true: filings without news, no open doubts, and real counts', () => {
  const { engine } = setup([filed('Alpha', '$56M'), filed('Beta', '$40M'), filed('Gamma', '$16M', { needs: 'decision' }), filed('Delta', '$9M'), filed('Epsilon', '$90M', { status: 'Announced' }), filed('Zeta', '$80M', { decision: 'no' }), filed('Eta', '$70M', { date: '2026-11-01' })]);
  assert.deepEqual(quiet(engine, TODAY).map((r) => r.name), ['Alpha', 'Beta', 'Delta']);
  const all = posts(engine, TODAY);
  assert.deepEqual(all.map((p) => p.id).slice(0, 4), ['quiet', 'rounds', 'market', 'investors']);
  const [first, rounds, , investors] = all;
  assert.match(first.linkedin, /^Alpha raised \$56M\. Beta raised \$40M\. Delta raised \$9M\./);
  assert.ok(first.raises.every((r) => !r.approved), 'the owner is told that he has not approved them');
  const seeds = engine.get().usable.filter((r) => r.stage === 'Seed' && r.usd);
  assert.ok(rounds.linkedin.includes(`I counted ${seeds.length} seed rounds from 2026`));
  assert.match(investors.linkedin, /1\. Investor \d: \d+\n2\. /);
  for (const p of all) {
    assert.ok(lettersOnX(p.x) <= X_LIMIT, `${p.id}: ${lettersOnX(p.x)} letters`);
    assert.ok(p.page.startsWith(`${SITE}/`) && p.x.includes(p.page) && !/undefined|NaN|null|  /.test(p.linkedin + p.x), p.id);
    assert.ok(!/https?:/.test(p.linkedin), 'the link goes into the first comment');
  }
});

test('without three quiet filings there is no post about them, and an empty panel has no posts', () => {
  assert.ok(!posts(setup([filed('Alpha', '$56M')]).engine, TODAY).some((p) => p.id === 'quiet'));
  const { db } = setup();
  db.raises = [];
  assert.deepEqual(posts(createEngine(db), TODAY), []);
});

test('listing texts keep the limits of the places they are for', () => {
  const [, hunt, news] = listings(setup().engine), text = (place, start) => place.texts.find(([label]) => label.startsWith(start))[1];
  assert.ok(text(hunt, 'Tagline').length <= 60 && text(hunt, 'Description').length <= 260 && text(news, 'Title').length <= 80);
});

test('$500 a day is translated into customers', () => {
  assert.deepEqual(perDay(500, [{ price: 49, monthly: true }, { price: 149, monthly: true }, { price: 39 }, { price: 1490 }, { price: 750 }]).offers.map((o) => o.text), ['307 clients who pay $49 a month at the same time', '101 clients who pay $149 a month at the same time', '13 sales of $39 every day', 'one sale of $1,490 every 2 days', 'one sale of $750 every day']);
});

test('the two-week plan goes on the owner\'s list once', () => {
  const { db } = setup(), api = createApi({ db, runner: { online: true, state: () => ({ running: false }), configured: () => true }, files: { place: 'x', save: () => {} }, today: () => TODAY });
  const { count } = api.POST.startPlan({});
  assert.equal(db.todos.length, count);
  assert.deepEqual([db.todos[0].due, db.todos.at(-1).due], ['2026-12-30', '2027-01-12']);
  assert.throws(() => api.POST.startPlan({}), /started already/);
  api.POST.posted({ id: 'quiet' });
  assert.equal(api.GET.marketing().posts.length > 2 && db.settings.posted.quiet, TODAY);
  assert.deepEqual([api.GET.money().perDay.daily, api.GET.money().perDay.offers.length], [500, 2]);
});

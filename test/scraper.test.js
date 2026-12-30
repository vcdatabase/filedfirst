import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, beforeEach, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { judge, headquarters, shortAmount } from '../src/judge.js';
import { parseFiling, parseIndex } from '../src/parse.js';
import { aged } from './aged.js';

const here = fileURLToPath(new URL('.', import.meta.url));
const raw = (id) => readFileSync(join(here, 'filings', `${id.replaceAll('-', '')}.xml`), 'utf8');
const filing = (id, changes = {}) => ({ ...parseFiling(raw(id)), ...changes });
const answer = (f, context = {}) => judge(f, { filed: '2026-12-28', ...context });
const CODERABBIT = '0002014393-26-000005';

// ---------- Accuracy on real filings ----------

test('matches an independent reading of 8 real filings', () => {
  const others = JSON.parse(readFileSync(join(here, 'independent.json'), 'utf8'));
  assert.equal(others.length, 8);
  for (const other of others) {
    const mine = filing(other.accession_number);
    assert.deepEqual(
      [mine.name, mine.sold, mine.offered, mine.firstSale || null, mine.industry, mine.city, mine.region, Number(mine.investorCount), mine.incorporated || null, mine.amountNote || null, mine.otherSecurity || null, mine.securities.length, mine.people.length],
      [other.issuer.name, other.total_amount_sold, other.total_offering_amount, other.date_of_first_sale, other.industry_group, other.issuer.address.city, other.issuer.address.state_or_country, other.total_number_already_invested, other.issuer.year_of_incorporation, other.amounts_clarification, other.other_security_description, other.security_types.length, other.related_persons.length],
    );
  }
});

test('judges the real filings correctly', () => {
  const expected = {
    [CODERABBIT]: 'YES', '0001837807-26-000001': 'YES', '0002172235-26-000002': 'YES', '0002172175-26-000001': 'YES', '0002172070-26-000001': 'YES',
    '0002172205-26-000001': 'REVIEW', '0002172172-26-000001': 'REVIEW', '0002172040-26-000020': 'NO', '0002080612-26-000070': 'NO',
  };
  for (const [id, want] of Object.entries(expected)) assert.equal(answer(filing(id)).answer, want, id);
  assert.match(answer(filing('0002172040-26-000020')).reason, /Not believable.*999,000,000,000/);
  assert.match(answer(filing('0002172205-26-000001')).reason, /conversion of securities/);
});

test('judges the harder cases', () => {
  const base = filing(CODERABBIT);
  const check = (changes, want, context) => assert.equal(answer({ ...base, ...changes }, context).answer, want, JSON.stringify(changes));
  check({}, 'NO', { listed: true });
  check({}, 'REVIEW', { filingsByCompany: 2 });
  check({ sold: 0 }, 'NO');
  check({ sold: null, soldAsFiled: 'Unknown' }, 'REVIEW');
  check({ securities: ['Debt'] }, 'NO');
  check({ securities: ['Debt', 'Equity'] }, 'YES');
  check({ merger: true }, 'NO');
  check({ industry: 'Residential' }, 'NO');
  check({ industry: 'Restaurants' }, 'REVIEW');
  check({ exemptions: ['06b', '3C.7'] }, 'NO');
  check({ name: 'Acme Growth Fund' }, 'REVIEW');
  check({ firstSale: '2024-01-01' }, 'REVIEW');
  check({ sold: 70_000_000 }, 'REVIEW');
  check({ offered: null, offeredAsFiled: 'Indefinite' }, 'YES');
});

test('writes amounts and places like the main sheet', () => {
  for (const [amount, want] of [[53269947, '$53.3M'], [5419834, '$5.4M'], [40000, '$40K'], [999999, '$1M'], [1.2e9, '$1.2B'], [27e6, '$27M'], [0, '$0'], [850, '$850']])
    assert.equal(shortAmount(amount), want);
  assert.equal(headquarters(filing(CODERABBIT)), 'San Francisco, California, United States');
  assert.equal(headquarters(filing('0002172205-26-000001')), 'London, United Kingdom');
});

test('reads the daily list once per filing', () => {
  const rows = parseIndex(['CIK|Company Name|Form Type|Date Filed|File Name', '1|A|D|20261228|edgar/data/1/0000000001-26-000001.txt',
    '2|A partner|D|20261228|edgar/data/2/0000000001-26-000001.txt', '3|B|D/A|20261228|edgar/data/3/0000000003-26-000001.txt', '4|C|DEF 14A|20261228|edgar/data/4/x.txt'].join('\n'));
  assert.deepEqual(rows.map((row) => [row.id, row.filed]), [['0000000001-26-000001', '2026-12-28'], ['0000000003-26-000001', '2026-12-28']]);
  assert.throws(() => parseIndex('1|A|D|20261228|broken'));
});

// ---------- Not losing anything: the whole program against a pretend SEC ----------

const ids = readdirSync(join(here, 'filings')).map((f) => f.slice(0, -4)).map((f) => `${f.slice(0, 10)}-${f.slice(10, 12)}-${f.slice(12)}`);
const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(new Date());
let server, base, faults, hits, agents;

before(async () => {
  server = createServer((request, response) => {
    const url = request.url;
    hits[url] = (hits[url] ?? 0) + 1;
    agents.add(request.headers['user-agent']);
    const send = (status, body = '') => { response.writeHead(status); response.end(body); };
    const fault = Object.entries(faults).find(([part]) => url.includes(part))?.[1]?.(hits[url]);
    if (fault) return fault === 'cut' ? send(200, '<?xml version="1.0"?><edgarSubmission><primaryIssuer>') : send(fault);
    if (url.endsWith('/index.json')) return send(200, JSON.stringify({ directory: { item: [{ name: `master.${today.replaceAll('-', '')}.idx` }] } }));
    if (url.endsWith('.idx')) return send(200, 'CIK|Company Name|Form Type|Date Filed|File Name\n' + ids.map((id) => `${Number(id.slice(0, 10))}|X|D|${today.replaceAll('-', '')}|edgar/data/${Number(id.slice(0, 10))}/${id}.txt`).join('\n'));
    if (url.includes('company_tickers')) return send(200, '{"0":{"cik_str":320193}}');
    if (url.endsWith('primary_doc.xml')) return send(200, aged(raw(url.split('/').at(-2)), today));
    if (url.endsWith('.txt')) return send(200, `<SEC-DOCUMENT>\n<XML>\n${aged(raw(url.split('/').at(-1).slice(0, -4)), today)}\n</XML>`);
    send(404);
  });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => server.close());
beforeEach(() => { faults = {}; hits = {}; agents = new Set(); });

const run = (home, ...extra) => new Promise((done) => {
  execFile(process.execPath, [join(here, '..', 'src', 'scrape.js'), '--days', '1', '--sec-only', ...extra],
    { env: { ...process.env, SEC_BASE: base, SCRAPER_HOME: home, SEC_CONTACT: 'Tester test@example.com', WAIT_SCALE: '0' } },
    (error, out, err) => done({ code: error?.code ?? 0, out: out + err }));
});
const newHome = () => mkdtempSync(join(tmpdir(), 'scraper-'));

test('a normal run reads everything and says who it is', async () => {
  const home = newHome(), { code, out } = await run(home);
  assert.equal(code, 0, out);
  assert.match(out, /listed 9 filings; 9 read \+ 0 failed/);
  assert.ok(existsSync(join(home, 'output', `funding-${today}.xlsx`)));
  assert.deepEqual([...agents], ['Tester test@example.com']);
});

test('errors, blocks, cut-off and missing pages are recovered', async () => {
  faults = {
    '000201439326000005/primary': (n) => n < 4 && 500,
    '000183780726000001/primary': (n) => n < 3 && 429,
    '000217223526000002/primary': (n) => n < 3 && 'cut',
    '000217207026000001/primary': () => 404,
  };
  const { code, out } = await run(newHome());
  assert.equal(code, 0, out);
  assert.match(out, /listed 9 filings; 9 read \+ 0 failed/);
});

test('a page that keeps failing is reported, then collected next time', async () => {
  const home = newHome();
  faults = { '000201439326000005': () => 500 };
  const first = await run(home);
  assert.match(first.out, /listed 9 filings; 8 read \+ 1 failed/);
  assert.match(first.out, /FAILED +1 /);
  faults = {}; hits = {};
  const second = await run(home);
  assert.match(second.out, /listed 9 filings; 9 read \+ 0 failed/);
  const downloads = Object.keys(hits).filter((url) => url.endsWith('primary_doc.xml'));
  assert.equal(downloads.length, 1, 'only the missing filing is downloaded again');
});

test('if the SEC is down it stops, keeps the queue and says so', async () => {
  const home = newHome();
  faults = { primary_doc: () => 503 };
  const first = await run(home);
  assert.equal(first.code, 1);
  assert.match(first.out, /PROBLEM: Stopped early/);
  assert.match(first.out, /listed 9 filings; 0 read \+ 9 failed/);
  faults = {};
  assert.match((await run(home)).out, /9 read \+ 0 failed/);
});

test('while the SEC refuses everything, only the first page is tried again and again', async () => {
  faults = { '/': () => 403 };
  const { code, out } = await run(newHome());
  assert.equal(code, 1);
  assert.match(out, /PROBLEM: .*daily list could not be read/);
  assert.deepEqual(Object.values(hits), [5, 1], JSON.stringify(hits));
});

test('a daily list that cannot be read is a problem, not an empty day', async () => {
  faults = { 'master.': () => 500 };
  const { code, out } = await run(newHome());
  assert.equal(code, 1);
  assert.match(out, /PROBLEM: .*daily list could not be read/);
});

test('a damaged saved file is reported, not skipped', async () => {
  const home = newHome();
  await run(home);
  writeFileSync(join(home, 'data', 'raw', `${CODERABBIT}.xml`), '<edgarSubmission></edgarSubmission>');
  assert.match((await run(home)).out, /8 read \+ 1 failed/);
});

test('--publish saves YES and REVIEW, and nothing if listed companies are unknown', async () => {
  const home = newHome();
  faults = { company_tickers: () => 500 };
  assert.match((await run(home, '--publish')).out, /Nothing published/);
  assert.ok(!existsSync(join(home, 'store')));
  faults = {};
  assert.equal((await run(home, '--publish')).code, 0);
  const lines = readFileSync(join(home, 'store', 'filings.jsonl'), 'utf8').trim().split('\n').map((line) => JSON.parse(line));
  assert.deepEqual(lines.map((r) => r.answer).sort(), ['REVIEW', 'REVIEW', 'YES', 'YES', 'YES', 'YES', 'YES']);
  assert.deepEqual(JSON.parse(readFileSync(join(home, 'store', 'coverage.json'), 'utf8')), { from: today, to: today });
});

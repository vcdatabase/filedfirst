// The intelligence engine and the admin panel. Every company, firm and person here is invented.
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { range, accuracy, pickChecks } from '../src/admin/accuracy.js';
import { drafts, LIMIT } from '../src/admin/messages.js';
import { needs, ownRates, path, totals } from '../src/admin/money.js';
import { createPanel } from '../src/admin/server.js';
import { investorsToCheck, jobs, tick } from '../src/admin/tasks.js';
import { boardLinks, indexPeople } from '../src/boards.js';
import { leaveInInbox, openDb, privateFolder } from '../src/db.js';
import { findJobBoard, readJobs } from '../src/hiring.js';
import { readHistory } from '../src/history.js';
import { lastCovered, missingDays, openDays } from '../src/coverage.js';
import { brief, briefHtml, briefSheet, fits, investorBrief, investorHtml } from '../src/intel/brief.js';
import { addDays, cleanPlace, cleanRound, cleanSectors, median, shortUsd } from '../src/intel/clean.js';
import { createEngine } from '../src/intel/engine.js';
import { fromSheetRow, sameRaise, takeIn, toSheetRow } from '../src/intel/intake.js';
import { changes, describe, investors, pairs, repeats } from '../src/intel/market.js';
import { createRates, readEcb, savedRates } from '../src/intel/rates.js';
import { readPlans } from '../src/intel/signals.js';
import { lock, makeKeys, unlock } from '../src/lock.js';
import { createWeb } from '../src/web.js';

const TODAY = '2026-12-30';
const temp = () => mkdtempSync(join(tmpdir(), 'raises-'));
let number = 0;
/** A raise from the owner's sheet, unless told otherwise. */
const raise = (changes = {}) => ({ id: `t${++number}`, origin: 'sheet', name: `Company ${number}`, website: `https://company${number}.example`, round: 'Seed', amount: '$5M', investors: ['Alder Capital'], sector: 'Fintech, B2B', hq: 'Austin, Texas, United States', date: '2026-12-20', about: 'Makes invoices.', press: `https://news.example/${number}`, status: 'Announced', decision: 'yes', ...changes });
const found = (changes = {}) => ({ origin: undefined, name: 'Newco', website: 'https://newco.example', round: 'Series A', amount: '$20M', investors: ['Birch Partners'], lead: [], sector: 'Fintech', hq: 'Austin, Texas, United States', date: '2026-12-28', about: '', press: 'https://news.example/newco', status: 'Announced', tab: 'Raises', why: '', evidence: [], backersFound: [], earlierBackers: [], filing: null, board: [], ...changes });
const FIRMS = [{ id: 'alder.example', name: 'Alder Capital', website: 'https://alder.example', linkedin: '' }, { id: 'birch.example', name: 'Birch Partners', website: 'https://birch.example', linkedin: '' }];
const database = (raises = []) => { const folder = temp(), db = openDb(folder); db.raises.push(...raises); db.firms.push(...structuredClone(FIRMS)); return Object.assign(db, { folder }); };

// ---------- Your private data ----------

test('private data lives outside the public project, is backed up, and a damaged file is never overwritten', () => {
  assert.equal(privateFolder('/a/filedfirst').endsWith('filedfirst-private'), true);
  assert.ok(!privateFolder('/a/filedfirst').startsWith('/a/filedfirst/'));
  const folder = temp(), db = openDb(folder);
  db.leads.push({ id: 'l1', name: 'Ann Lee' });
  db.save('leads');
  assert.equal(openDb(folder).leads[0].name, 'Ann Lee');
  db.leads[0].name = 'Ann B. Lee';
  db.save('leads');
  const [day] = readdirSync(join(folder, 'backup'));
  assert.match(readFileSync(join(folder, 'backup', day, 'leads.json'), 'utf8'), /Ann Lee/);
  assert.equal(new Set([db.newId('r'), db.newId('r'), db.newId('r')]).size, 3);
  writeFileSync(join(folder, 'db', 'leads.json'), '[{"id":');
  assert.throws(() => openDb(folder), /damaged.*backup/s);
  assert.equal(readFileSync(join(folder, 'db', 'leads.json'), 'utf8'), '[{"id":');
});

// ---------- Taking in new raises ----------

test('a new raise waits for a decision; your own values and answers are never overwritten', () => {
  const db = database([raise({ name: 'Newco', website: 'https://www.newco.example/about', round: 'Series A', amount: '$20M', date: '2026-12-26', hq: 'Dallas, Texas, United States', about: '' })]);
  const change = takeIn(db, { raises: [found({ about: 'Sells tax software.', hq: 'Austin' }), found({ name: 'Other', website: 'https://other.example', press: 'https://news.example/other' })], from: '2026-12-28', to: '2026-12-29' });
  assert.deepEqual(change, { added: 1, updated: 0, matched: 1 });
  assert.equal(db.raises[0].hq, 'Dallas, Texas, United States'); // yours stays
  assert.equal(db.raises[0].about, 'Sells tax software.'); // a blank is filled
  assert.deepEqual([db.raises[1].needs, db.raises[1].decision], ['approval', '']);
  db.raises[1].decision = 'no';
  takeIn(db, { raises: [found({ name: 'Other', website: 'https://other.example', press: 'https://news.example/other' })], from: '2026-12-29', to: '2026-12-30' });
  assert.deepEqual([db.raises.length, db.raises[1].decision], [2, 'no']); // it does not come back
});

test('the next round of a company stays separate, and more money soon after becomes a question', () => {
  assert.equal(sameRaise(found(), found({ press: '', date: '2026-11-15' })), true);
  assert.equal(sameRaise(found(), found({ press: '', round: 'Series B' })), false);
  assert.equal(sameRaise(found(), found({ press: '', amount: '$45M' })), false);
  assert.equal(sameRaise(found(), found({ press: '', date: '2026-06-01' })), false);
  assert.equal(sameRaise(found({ website: '' }), found({ website: '', press: '', name: 'NewCo, Inc.' })), true);
  const db = database([raise({ name: 'Newco', website: 'https://newco.example', round: 'Seed', amount: '$5M', date: '2026-08-12' })]);
  takeIn(db, { raises: [found()], from: TODAY, to: TODAY });
  assert.equal(db.raises[1].needs, 'decision');
  assert.match(db.raises[1].why, /You already have Newco: Seed, \$5M on Aug 12, 2026\. Is this new money/);
});

test('your answers survive the next daily run, which finds the same raises again', () => {
  const again = () => ({ from: '2026-12-28', to: '2026-12-29', raises: [found({ status: 'Filed', press: '', filing: { id: '1', url: 'https://sec.example/1', sold: 20e6 }, board: [{ person: 'Ruth Falk', firm: 'Birch Partners' }], backersFound: [{ name: 'Cedar Fund', match: 'New: not in your list', role: 'Lead' }, { name: 'Ann Lee', match: 'New: not in your list', role: 'Participant' }] })] });
  const db = database([raise({ name: 'Newco', website: 'https://newco.example', round: 'Seed', amount: '$5M', date: '2026-09-12' })]);
  takeIn(db, again());
  const newco = db.raises[1];
  newco.board[0].confirmed = true;
  newco.backersFound[0].checked = 'no';
  db.settings.people = ['ann lee'];
  takeIn(db, again());
  assert.equal(db.raises.length, 2);
  assert.deepEqual([newco.board, newco.backersFound[0].checked, newco.needs], [[{ person: 'Ruth Falk', firm: 'Birch Partners', confirmed: true }], 'no', 'decision']);
  assert.match(newco.why, /Is this new money/); // the open question stays until you answer it
  assert.deepEqual(investorsToCheck(db), []);
  takeIn(db, { ...again(), raises: [found({ status: 'Announced', press: 'https://news.example/newco' })] });
  assert.equal(newco.status, 'Confirmed'); // now the filing and the announcement are both here, and they agree
  takeIn(db, again());
  assert.equal(newco.status, 'Confirmed'); // a news site that is offline today changes nothing
});

test('a run without your lists still recognises your investors and partners', () => {
  const db = database();
  db.people.push({ name: 'Matthew Oduya-Lind', firm: 'Alder Capital', title: 'Partner' }, ...Array.from({ length: 60 }, (_, i) => ({ name: `Person Number${i}`, firm: 'Crowd' })));
  takeIn(db, { from: TODAY, to: TODAY, raises: [found({ people: ['Matt Oduya-Lind (Director)', 'Zoe Grant (Executive Officer, Director)'], backersFound: ['Alder Capital', 'Birch', 'Cedar Fund'].map((name) => ({ name, match: '', website: '', linkedin: '', role: 'Participant' })) })] });
  const [newco] = db.raises;
  assert.deepEqual(newco.board.map((s) => [s.person, s.firm]), [['Matt Oduya-Lind', 'Alder Capital']]);
  assert.deepEqual(newco.backersFound.map((b) => [b.match, b.website]), [['In your list', 'https://alder.example'], ['Maybe in your list as: Birch Partners', ''], ['New: not in your list', '']]);
  assert.ok(!('people' in newco), 'names from the filing are not kept');
});

test('a daily result can be opened only with the private key', async () => {
  const mine = await makeKeys(), other = await makeKeys(), text = JSON.stringify({ raises: 'x'.repeat(50_000) + ' €' }), box = await lock(text, mine.publicKey);
  assert.equal(await unlock(box, mine.privateKey), text);
  assert.ok(JSON.stringify(box).length < 5000 && !JSON.stringify(box).includes('raises'));
  await assert.rejects(unlock(box, other.privateKey));
  assert.ok(!('d' in mine.publicKey) && 'd' in mine.privateKey);
});

test('when the time is up, only saved pages are used and the rest is counted', async () => {
  const web = createWeb(temp(), { minutes: -1 });
  await assert.rejects(web.get('https://news.example/a'), /Left for the next run/);
  assert.deepEqual([web.count.left, web.count.read, await web.exists('news.example')], [1, 0, false]);
});

test('rows go into the sheet in its own column order and come back the same', () => {
  const row = toSheetRow(raise({ name: 'Newco', website: 'https://www.newco.example', investors: ['Alder Capital', 'Birch Partners'] }));
  assert.deepEqual([row.length, row[0], row[2], row[6]], [14, 'newco.example', 'Newco', 'Alder Capital, Birch Partners']);
  assert.deepEqual(fromSheetRow({ startup_name: 'Newco', investors: 'Alder Capital, Birch Partners' }, 's1').investors, ['Alder Capital', 'Birch Partners']);
});

// ---------- Which days we can vouch for ----------

test('a day counts as collected only when its SEC list was out and every filing was read', () => {
  const dates = ['2026-12-30', '2026-12-29', '2026-12-28'];
  assert.deepEqual(openDays({ dates, noList: ['2026-12-30'] }), ['2026-12-30']); // a Wednesday before 10 pm
  assert.deepEqual(openDays({ dates: ['2026-12-27', '2026-12-26'], noList: ['2026-12-27', '2026-12-26'] }), []); // a weekend never has one
  assert.deepEqual(openDays({ dates: ['2026-12-26', '2026-12-25'], noList: ['2026-12-26', '2026-12-25'] }), []); // a holiday, looked at a day later
  assert.deepEqual(openDays({ dates, unread: ['2026-12-28'], waiting: [{ listed: '2026-12-29', tries: 1 }, { listed: '2026-12-28', tries: 5 }, { listed: '2026-11-01', tries: 0 }] }), ['2026-12-28', '2026-12-29']);
  assert.deepEqual([lastCovered({ from: '2026-12-28', to: '2026-12-29', missed: ['2026-12-29'] }), lastCovered({ from: '2026-12-29', to: '2026-12-29', missed: ['2026-12-29'] })], ['2026-12-28', '']);
  const db = database([raise({ date: '2026-12-27' })]);
  takeIn(db, { from: '2026-12-28', to: '2026-12-29', missed: ['2026-12-29'], raises: [] });
  assert.deepEqual(missingDays(db, '2026-12-25', '2026-12-30'), ['2026-12-29', '2026-12-30']);
  takeIn(db, { from: '2026-12-29', to: '2026-12-30', missed: ['2026-12-30'], raises: [] });
  assert.deepEqual(missingDays(db, '2026-12-25', '2026-12-30'), ['2026-12-30']);
});

// ---------- Counting ----------

test('rounds, places, sectors and money are put into one form', () => {
  assert.deepEqual(['series a', 'Pre-Series A', 'Series H', 'Angel', ''].map(cleanRound), ['Series A', 'Seed+', 'Series F+', 'Other', 'Not stated']);
  assert.deepEqual(cleanPlace('London, UK'), { city: 'London', state: '', country: 'United Kingdom', region: 'Europe' });
  assert.deepEqual(cleanPlace('Singapore').city, 'Singapore');
  assert.deepEqual(cleanPlace('India'), { city: '', state: '', country: 'India', region: 'India' });
  assert.deepEqual(cleanSectors('Biotech, BioTech, AI/ML'), ['BioTech', 'AI/ML']);
  assert.deepEqual([999_600, 1_500_000, 143_000_000, 2.5e9, 400].map(shortUsd), ['$1M', '$1.5M', '$143M', '$2.5B', '$400']);
  assert.deepEqual([median([3, 1, 2]), median([1, 2, 3, 4]), median([])], [2, 2.5, null]);
});

test('other currencies use the published rate around that date, and an unknown one is never guessed', () => {
  const usd = createRates([{ date: '2026-01-01', USD: 1.1, INR: 100 }, { date: '2026-01-11', USD: 1.2, INR: 100 }]);
  assert.equal(usd('USD', '2026-01-01'), 1);
  assert.ok(Math.abs(usd('EUR', '2026-01-06') - 1.15) < 1e-9);
  assert.ok(Math.abs(usd('INR', '2026-01-01') - 0.011) < 1e-9);
  assert.equal(usd('XYZ', '2026-01-06'), null);
  assert.deepEqual(readEcb('<Cube time="2026-12-29"><Cube currency="USD" rate="1.07"/><Cube currency="GBP" rate="0.85"/></Cube>'), { date: '2026-12-29', USD: 1.07, GBP: 0.85 });
  assert.throws(() => readEcb('<html>Moved</html>'), /changed/);
  assert.ok(savedRates().length > 5);
  const engine = createEngine(database([raise({ amount: '€10M', date: '2026-06-15' }), raise({ amount: '10M crowns' }), raise({ amount: '' })])), [euro, crowns, none] = engine.get().raises;
  assert.ok(euro.usd > 10e6 && euro.usd < 14e6);
  assert.deepEqual([crowns.usd, none.usd], [null, null]);
});

test('investors are counted once however their name is written, and facts are recounted from the raises', () => {
  const db = database([raise({ investors: ['Alder Capital', 'Alder Capital, LLC', 'Birch Partners'] }), raise({ investors: ['alder capital'], amount: '$15M' }), raise({ investors: ['Alder', 'Birch Partners'], amount: '' })]);
  db.names.alder = 'alder.example';
  const { usable } = createEngine(db).get(), list = investors(usable, TODAY), all = describe(usable);
  assert.deepEqual(list.map((i) => [i.name, i.count]), [['Alder Capital', 3], ['Birch Partners', 2]]);
  assert.deepEqual([all.count, all.withAmount, all.usd, all.median], [3, 2, 20e6, 10e6]);
  assert.deepEqual(pairs(usable, 2).map((p) => [p.a, p.b, p.count]), [['Alder Capital', 'Birch Partners', 2]]);
});

test('a change is reported only when chance does not explain it', () => {
  const period = (total, robots) => Array.from({ length: total }, (_, i) => ({ sectors: [i < robots ? 'Robotics' : 'Other things'], country: 'India', stage: 'Seed' }));
  assert.deepEqual(changes(period(400, 60), period(400, 20)).map((c) => [c.name, c.now, c.before])[0], ['Robotics', 60, 20]);
  assert.deepEqual(changes(period(400, 24), period(400, 20)), []); // small
  assert.deepEqual(changes(period(80, 40), period(80, 2)), []); // too few raises
  assert.deepEqual(changes(period(800, 60), period(400, 30)), []); // twice the raises, the same share
});

test('a round reported twice is not called a second raise', () => {
  const same = { website: 'https://twice.example', name: 'Twice' }, { usable } = createEngine(database([raise({ ...same, date: '2026-05-01' }), raise({ ...same, date: '2026-05-10' }), raise({ name: 'Again', website: 'https://again.example', date: '2026-05-01' }), raise({ name: 'Again', website: 'https://again.example', date: '2026-07-01' })])).get();
  assert.deepEqual(repeats(usable).map((c) => [c.name, c.days]), [['Again', 61]]);
});

// ---------- Evidence about one company ----------

test('job boards are recognised and open jobs are counted by team', async () => {
  assert.deepEqual(findJobBoard(['https://newco.example/careers', '<script src="https://boards.greenhouse.io/embed/job_board/js?for=newco">']), { board: 'Greenhouse', name: 'newco' });
  assert.deepEqual(findJobBoard(['https://jobs.ashbyhq.com/newco/123']), { board: 'Ashby', name: 'newco' });
  assert.equal(findJobBoard(['https://newco.example/jobs']), null);
  const web = { get: async (url) => ({ text: JSON.stringify(url.includes('lever') ? [{ text: 'Account Executive', createdAt: Date.parse('2026-12-20'), categories: {} }, { text: 'Backend Engineer', createdAt: Date.parse('2026-09-01'), categories: {} }] : {}) }) };
  const jobsFound = await readJobs(web, { board: 'Lever', name: 'newco' }, TODAY);
  assert.deepEqual([jobsFound.open, jobsFound.newLast30Days, jobsFound.teams], [2, 1, [['Sales', 1], ['Engineering', 1]]]);
});

test('earlier SEC raises exclude updates and the filing itself', () => {
  const text = JSON.stringify({ name: 'Newco Inc', formerNames: [{ name: 'Oldco Inc' }], filings: { recent: { form: ['D', 'D/A', 'D', '8-K'], accessionNumber: ['4', '3', '2', '1'], filingDate: ['2026-12-28', '2026-02-01', '2025-01-05', '2024-01-01'] } } });
  assert.deepEqual(readHistory(text, { id: '4', filed: '2026-12-28' }), { earlier: [{ id: '2', date: '2025-01-05' }], formerNames: ['Oldco Inc'], tickers: [], complete: true });
});

test('a director is linked to a firm only by full name, and doubts are said', () => {
  const people = [{ name: 'Matthew Oduya-Lind', firm: 'Alder Capital' }, { name: 'Ruth T. Falk', firm: 'Birch Partners' }, { name: 'Ines Okoro', firm: 'Alder Capital' }, { name: 'Ines Okoro', firm: 'Birch Partners' }, ...Array.from({ length: 60 }, (_, i) => ({ name: `Person Number${i}`, firm: 'Crowd' }))];
  const links = (names) => boardLinks(names, indexPeople(people)).map((l) => [l.person, l.firm, l.sure]);
  assert.deepEqual(links(['Matt Oduya-Lind (Director)']), [['Matt Oduya-Lind', 'Alder Capital', true]]);
  assert.deepEqual(links(['Matt Lind (Director)', 'Ruth B. Falk (Director)', 'Ruth Falk (Executive Officer, Director)']), []);
  assert.deepEqual(links(['Ines Okoro (Director)']).map(([, firm, sure]) => [firm, sure]), [['Alder Capital', false], ['Birch Partners', false]]);
});

test('plans come from the announcement, never from a quotation', () => {
  assert.deepEqual(readPlans(['The company will use the funding to hire engineers and expand into Europe.', '“We will use the capital to acquire companies,” said the CEO.']).map((p) => p.plan), ['Hiring', 'New markets']);
});

// ---------- What a client receives ----------

test('a market filter takes whole words, and an unknown amount is not dropped silently', () => {
  const [indiana, india, blank] = createEngine(database([raise({ hq: 'Gary, Indiana, United States' }), raise({ hq: 'Pune, India', amount: '$1M' }), raise({ amount: '' })])).get().raises;
  assert.deepEqual([fits(indiana, { places: ['India'] }), fits(india, { places: ['India'] })], [false, true]);
  assert.deepEqual([fits(india, { minUsd: 2e6 }), fits(blank, { minUsd: 2e6 })], [false, true]);
  assert.equal(fits(india, { exclude: ['invoices'] }), false);
});

test('clients see only approved raises, and the brief says which days are missing', () => {
  const db = database([raise({ date: '2026-12-24', name: 'Fromsheet' }), { ...raise({ name: 'Waiting', date: '2026-12-29', origin: undefined }), decision: '' }, { ...raise({ name: 'Leftout', date: '2026-12-29', origin: undefined }), decision: 'no' }, raise({ name: 'Approved', date: '2026-12-29', origin: undefined, status: 'Filed', amount: '', filing: { id: '9', url: 'https://www.sec.example/9', sold: 3_000_000 } })]);
  db.runs.push({ from: '2026-12-28', to: '2026-12-29' });
  const gaps = missingDays(db, '2026-12-24', '2026-12-29'), engine = createEngine(db), data = brief(engine, { sectors: ['Fintech'], company: 'A & B <Ltd>' }, { to: TODAY, gaps }), html = briefHtml(data, { name: 'Owner' }, { sample: true });
  assert.deepEqual(gaps, ['2026-12-25', '2026-12-26', '2026-12-27']);
  assert.deepEqual(data.picks.map((p) => p.raise.name), ['Approved', 'Fromsheet']);
  assert.ok(html.includes('Not covered yet: Dec 25, Dec 26 and Dec 27.') && html.includes('A &amp; B &lt;Ltd&gt;') && html.includes('https://www.sec.example/9'));
  assert.ok(!/Waiting|Leftout|on average/.test(html));
  assert.ok(!html.includes('A person checked each one')); // one raise is from the older sheet
  assert.ok(briefHtml(brief(engine, {}, { to: TODAY, days: 3 }), {}).includes('A person checked each one'));
  assert.equal(String.fromCharCode(...briefSheet(data).subarray(0, 2)), 'PK');
});

test('client files never name the people in your partner list', () => {
  const seat = (confirmed) => [{ person: 'Ruth Falk', firm: 'Birch Partners', title: 'Partner', confirmed }], one = (confirmed) => { const engine = createEngine(database([raise({ investors: [], board: seat(confirmed) })])); return briefHtml(brief(engine, {}, { to: TODAY, days: 30 }), {}); };
  assert.ok(one(true).includes('Birch Partners has a seat on the board') && !one(true).includes('Ruth Falk'));
  assert.ok(!one(undefined).includes('Birch Partners')); // you have not confirmed it yet
});

test('the investor list shows only what investors did, each with its proof', () => {
  const engine = createEngine(database([raise({ investors: ['Alder Capital', 'Ann Lee'], date: '2026-12-20' }), raise({ investors: ['Alder Capital'], date: '2026-08-01' }), raise({ investors: ['Birch Partners'], date: '2026-01-01' }), raise({ investors: ['Birch Partners'], sector: 'BioTech' })]));
  const data = investorBrief(engine, { sectors: ['Fintech'] }, { to: TODAY });
  assert.deepEqual(data.picks.map((i) => [i.name, i.count, i.fresh]), [['Alder Capital', 2, 1]]);
  assert.match(investorHtml(data, {}), /https:\/\/news\.example\//);
});

test('drafts are specific, true, short, and end with a question or an offer', () => {
  const db = database([raise({ name: 'Marlow', investors: ['Alder Capital'], date: '2026-12-20' }), raise({ name: 'Quill', investors: ['Birch Partners'], date: '2026-12-22' })]), engine = createEngine(db);
  const { messages, proof } = drafts({ name: 'Ann Lee', kind: 'founder', sectors: ['Fintech'] }, engine, TODAY);
  assert.match(messages[0].body, /^Hi Ann — two firms that just backed Fintech startups: Birch Partners \(Quill\) and Alder Capital \(Marlow\)\. I have 2 investors active/);
  assert.equal(proof.length, 2);
  const recruiter = drafts({ name: 'Bo', kind: 'recruiter', sectors: ['Fintech'] }, engine, TODAY, { price: '$149 a month' }).messages;
  assert.ok(messages.concat(recruiter).every((m) => m.body.length <= LIMIT && /\?/.test(m.body)));
  assert.match(recruiter.at(-1).body, /\$149 a month/);
  assert.deepEqual(drafts({ name: 'Cy', kind: 'recruiter', sectors: ['Robotics'] }, engine, TODAY).messages, []); // nothing true to say
});

// ---------- Your work and your money ----------

test('the jobs list holds only what a person must do', () => {
  const db = database([raise({ date: '2026-12-29' }), { ...raise({ origin: undefined, decision: '' }), needs: 'approval' }, { ...raise({ origin: undefined, decision: '' }), needs: 'decision' }]);
  db.settings.messagesADay = 0;
  assert.deepEqual(jobs(db, TODAY).map((j) => [j.id, j.count]), [['approve', 1], ['decide', 1]]);
  db.clients.push({ id: 'c1', company: 'Acme', status: 'active', nextBrief: '2026-12-30', paidUntil: '2027-01-03' }, { id: 'c2', company: 'Paused', status: 'paused' });
  db.sales.push({ client: 'Acme', usd: 149, date: '2026-12-01', paidOn: '' });
  assert.deepEqual(jobs(db, TODAY).slice(2).map((j) => [j.id, j.count]), [['briefs', 1], ['unpaid', 1], ['renew', 1]]);
});

test('a repeating job comes back on its next date', () => {
  assert.equal(tick({ repeat: 'weekly', due: '2026-12-28' }, true, TODAY).due, '2027-01-06');
  assert.equal(tick({ repeat: 'monthly', due: '2027-01-31' }, true, '2027-01-31').due, '2027-02-28');
  assert.equal(tick({ repeat: '' }, true, TODAY).done, TODAY);
});

test('no accuracy figure before 30 checks, and the range is honest', () => {
  const checks = (right, wrong) => [...Array(right).fill('right'), ...Array(wrong).fill('wrong')].map((answer) => ({ answer, column: 'funding_amount' }));
  assert.deepEqual([accuracy(checks(29, 0)).enough, accuracy(checks(28, 2)).enough], [false, true]);
  assert.ok(!/%/.test(accuracy(checks(29, 0)).note));
  const [low, high] = range(30, 30);
  assert.ok(low > 0.88 && low < 0.89 && high === 1);
  const db = database([raise({ evidence: [{ column: 'funding_amount', value: '$5M', url: 'https://news.example' }] }), raise({ id: 'mine', origin: undefined, evidence: [{ column: 'funding_amount', value: '$5M', url: 'https://news.example' }] })]);
  assert.deepEqual(pickChecks(db, 5).map((c) => c.raiseId), ['mine']);
});

test('the money page counts only what was paid and marks what is missing', () => {
  assert.deepEqual(totals([{ usd: 149, paidOn: '2026-12-01' }, { usd: 750, paidOn: '' }]), { paid: 149, waiting: 750, months: [{ month: '2026-12', usd: 149 }] });
  const p = path({ goal: 10_000, by: '2027-01-12', messagesADay: 10, replyRate: 0.4, buyRate: 0.05, price: 100, months: 1 }, 0, TODAY);
  assert.deepEqual([p.days, p.messages, p.replies, p.buyers, p.brings, p.buyersNeeded, p.messagesNeeded], [10, 100, 40, 2, 200, 100, 5000]);
  assert.deepEqual(needs(10_000, 2, [{ price: 100, monthly: true }, { price: 1000 }]).map((o) => o.buyers), [50, 10]);
  assert.deepEqual(ownRates([{ firstSent: TODAY, stage: 'client' }]).buyRate, null); // one sale proves nothing
});

test('a new investor name is asked about once', () => {
  const db = database([{ ...raise({ origin: undefined }), backersFound: [{ name: 'Cedar Fund', match: 'Not in your list', role: 'Lead' }, { name: 'Alder', match: 'Maybe in your list as: Alder Capital', role: 'Participant' }, { name: 'Birch Partners', match: 'In your list', role: 'Participant' }] }]);
  assert.deepEqual(investorsToCheck(db).map((i) => [i.name, i.maybe]), [['Alder', ['Alder Capital']], ['Cedar Fund', []]]);
});

// ---------- The panel itself ----------

const PORT = 45_178, base = `http://127.0.0.1:${PORT}`;
let panel, folder;
const ask = async (path, body, headers = { 'X-Panel': '1' }) => { const answer = await fetch(`${base}/api/${path}`, { method: body ? 'POST' : 'GET', headers, body: body && JSON.stringify(body) }); return { status: answer.status, data: (answer.headers.get('content-type') ?? '').includes('json') ? await answer.json() : await answer.text() }; };
before(async () => {
  folder = temp();
  const db = openDb(folder);
  db.raises.push(raise({ name: 'Old', date: '2026-12-27' }));
  db.firms.push(...structuredClone(FIRMS));
  db.save('raises', 'firms');
  leaveInInbox(folder, { from: '2026-12-28', to: '2026-12-29', sources: [], raises: [found({ backersFound: [{ name: 'Cedar Fund', match: 'Not in your list', role: 'Lead' }], investors: ['Cedar Fund'] })] });
  panel = createPanel({ folder, port: PORT, today: () => TODAY, log: () => {} });
  await new Promise((ready) => panel.server.listen(PORT, '127.0.0.1', ready));
});
after(() => panel.server.close());

test('another website in the same browser cannot read or change anything', async () => {
  assert.equal((await ask('home', null, {})).status, 403);
  assert.equal((await ask('home', null, { 'X-Panel': '1', Origin: 'https://evil.example' })).status, 403);
  assert.equal((await ask('raise', { id: 'x' }, { Origin: 'https://evil.example' })).status, 403);
  for (const path of ['../db/raises.json', '..%2Fdb%2Fraises.json', 'raises.json']) assert.equal((await ask(`file/${path}`)).status, 404);
  assert.equal((await fetch(`${base}/`)).headers.get('content-security-policy').includes("default-src 'none'"), true);
});

test('from the inbox to the sheet: decide, check the investor, copy, mark as pasted', async () => {
  const { data } = await ask('raises?view=approve');
  assert.deepEqual([data.total, data.items[0].name], [1, 'Newco']);
  assert.ok(existsSync(join(folder, 'inbox', 'done')));
  const { id } = data.items[0];
  await ask('raise', { id, decision: 'yes' });
  await ask('investor', { name: 'Cedar Fund', answer: 'new', website: 'https://cedar.example' });
  const copy = (await ask('copy', {})).data;
  assert.deepEqual([copy.ids, copy.text.split('\t')[6]], [[id], 'Cedar Fund']);
  await ask('copied', { ids: copy.ids });
  assert.equal((await ask('copy', {})).data.ids.length, 0);
  const kept = openDb(folder);
  assert.deepEqual([kept.raises[1].decision, kept.names['cedar fund'], kept.firms.at(-1).status], ['yes', 'cedar.example', 'New']);
});

test('a copied cell can never start a formula', async () => {
  const { id } = (await ask('raises?view=all&q=newco')).data.items[0];
  await ask('raise', { id, fields: { name: '=IMPORTDATA("x")\ta', round: 'Series A', date: '2026-12-28' }, decision: 'yes' });
  const db = openDb(folder);
  assert.equal(db.raises[1].name, '=IMPORTDATA("x")\ta');
  db.raises[1].copiedAt = '';
  db.save('raises');
  const second = createPanel({ folder, port: PORT + 1, today: () => TODAY, log: () => {} });
  await new Promise((ready) => second.server.listen(PORT + 1, '127.0.0.1', ready));
  const { text } = await (await fetch(`http://127.0.0.1:${PORT + 1}/api/copy`, { method: 'POST', headers: { 'X-Panel': '1' }, body: '{}' })).json();
  second.server.close();
  assert.equal(text.split('\t')[2], '\'=IMPORTDATA("x") a');
  assert.equal(text.split('\n').length, 1);
});

test('a client gets a brief, and the next one is planned', async () => {
  const client = (await ask('record', { kind: 'clients', values: { company: 'Acme', sectors: ['Fintech'], status: 'active', every: 'week', nextBrief: TODAY, hacked: 'no' } })).data;
  assert.equal(client.hacked, undefined);
  assert.equal((await ask(`brief?client=${client.id}&kind=companies`)).data.count, 2);
  const { files } = (await ask('saveBrief', { client: client.id, kind: 'companies' })).data;
  assert.equal((await ask(`file/${files[0]}`, null, {})).status, 200);
  assert.equal((await ask('briefSent', { client: client.id })).data.nextBrief, '2027-01-06');
});

test('a list of leads is imported once, with its status', async () => {
  const csv = 'Name,Profile,Status,Company\n"Lee, Ann",https://x.example/ann,To send,Acme\nBo Chan,https://x.example/bo,Replied,Beta\nBo Chan,https://x.example/bo,Replied,Beta\n,,,\n';
  assert.deepEqual((await ask('importLeads', { csv, kind: 'founder' })).data, { count: 2, skipped: 1 });
  assert.deepEqual((await ask('importLeads', { csv, kind: 'founder' })).data, { count: 0, skipped: 3 });
  const { leads } = (await ask('leads')).data;
  assert.deepEqual(leads.map((l) => [l.name, l.stage]), [['Lee, Ann', 'new'], ['Bo Chan', 'replied']]);
  const sent = (await ask('sent', { lead: leads[0].id })).data;
  assert.deepEqual([sent.stage, sent.next], ['sent', addDays(TODAY, 4)]);
  assert.equal((await ask('sent', { lead: leads[0].id })).data.next, ''); // one follow-up, then stop
});

test('collecting needs a name and an email first, and wrong input is explained', async () => {
  const run = await ask('run', { days: 1 });
  if (!existsSync(new URL('../config.json', import.meta.url))) assert.match(run.data.error, /Fill in your name and email/);
  else await ask('stop', {});
  assert.match((await ask('record', { kind: 'sales', values: { client: 'A' } })).data.error, /date and an amount/);
  assert.equal((await ask('record', { kind: '__proto__', values: {} })).status, 400);
  assert.equal((await ask('nothing')).status, 404);
});

test('the investor list can be searched, busiest firm first', async () => {
  const { createApi } = await import('../src/admin/api.js');
  const firm = (id, name, offices) => ({ id, name, offices, stages: 'Seed', sectors: 'Fintech', website: `https://${id}` });
  const raise = (id, investors) => ({ id, origin: 'sheet', name: id, website: `https://${id}.com`, round: 'Seed', amount: '$1M', investors, sector: 'Fintech', hq: 'London, United Kingdom', date: '2026-12-01', status: 'Announced', decision: 'yes' });
  const db = { raises: [raise('a', ['Beta Capital']), raise('b', ['Beta Capital'])], firms: [firm('alpha.vc', 'Alpha Capital', 'Paris (France)'), firm('beta.vc', 'Beta Capital', 'London (United Kingdom)')], names: {}, people: [], clients: [], leads: [], sales: [], checks: [], todos: [], runs: [], briefs: [], settings: {}, save() {}, newId: (p) => p };
  const api = createApi({ db, runner: { state: () => ({}), configured: () => true }, files: { place: '', save() {} } }), names = (q) => api.GET.firmlist({ q }).items.map((f) => [f.name, f.count]);
  assert.deepEqual(names(''), [['Beta Capital', 2], ['Alpha Capital', 0]]);
  assert.deepEqual(names('fintech paris'), [['Alpha Capital', 0]]);
});

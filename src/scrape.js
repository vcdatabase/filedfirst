// Run: npm start              last 7 days: SEC filings, announcements, company websites and investors
//      npm start 3            last 3 days
//      npm run sec            SEC filings only, without looking anything up
//      npm start 7 --publish  also updates store/, which the website is built from, and leaves a locked result for the online panel
//                             MINUTES=100 stops looking things up after that time and finishes with what is known
//      npm run demo           9 real filings, no internet needed
// With the folder filedfirst-private beside this one, results also go to the admin panel (npm run admin).
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { fileURLToPath } from 'node:url';
import { indexPeople } from './boards.js';
import { openDays } from './coverage.js';
import { leaveInInbox, openDb, privateFolder } from './db.js';
import { enrich } from './enrich.js';
import { pack } from './intel/intake.js';
import { lock } from './lock.js';
import { ECB, readEcb } from './intel/rates.js';
import { readMyList } from './investors.js';
import { judgeAll } from './judge.js';
import { makeList } from './mylist.js';
import { isCompleteFiling, isCompleteIndex, parseFiling, parseIndex } from './parse.js';
import { filingPath, fullTextPath } from './paths.js';
import { buildReport } from './report.js';
import { createClient } from './sec.js';
import { mergeStore, readStore, writeStore } from './store.js';
import { createWeb } from './web.js';

const HOME = resolve(process.env.SCRAPER_HOME ?? fileURLToPath(new URL('..', import.meta.url)));
const RAW = join(HOME, 'data', 'raw');
const STATE = join(HOME, 'data', 'state.json');
const CONFIG = join(HOME, 'config.json');
const STORE = join(HOME, 'store', 'filings.jsonl');
const COVERAGE = join(HOME, 'store', 'coverage.json');
const LOCKED = join(HOME, 'store', 'panel');
const KEEP_RESULTS = 45;
const PANEL_KEY = fileURLToPath(new URL('../panel-key.json', import.meta.url));
const MY_INVESTORS = join(HOME, 'private', 'investors.csv');
const PRIVATE = privateFolder(HOME);
const args = process.argv.slice(2), publishing = args.includes('--publish');

const readJson = (file, fallback) => (existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : fallback);
/** Written to a second file first, so a power cut cannot leave half a file. */
function save(file, content) {
  writeFileSync(file + '.tmp', content);
  renameSync(file + '.tmp', file);
}

function saveSpreadsheet(name, content) {
  const file = join(HOME, 'output', name);
  mkdirSync(join(HOME, 'output'), { recursive: true });
  try {
    writeFileSync(file, content);
    return file;
  } catch (error) {
    if (!['EBUSY', 'EPERM', 'EACCES'].includes(error.code)) throw error;
    const other = file.replace('.xlsx', `-${Date.now()}.xlsx`); // the first file is open in Excel
    writeFileSync(other, content);
    return other;
  }
}

async function contact() {
  const saved = process.env.SEC_CONTACT || readJson(CONFIG, {}).contact;
  if (saved) return saved;
  if (!process.stdin.isTTY) throw new Error('Set SEC_CONTACT to your name and email. The SEC requires it.');
  const ask = createInterface({ input: process.stdin, output: process.stdout });
  console.log('The SEC asks every automated tool to say who runs it. This goes only to sec.gov.');
  const name = (await ask.question('Your name or company: ')).trim();
  const email = (await ask.question('Your email: ')).trim();
  ask.close();
  if (!name || !/^\S+@\S+\.\S+$/.test(email)) throw new Error('A name and a valid email are needed. Please run it again.');
  save(CONFIG, JSON.stringify({ contact: `${name} ${email}` }, null, 2));
  return `${name} ${email}`;
}

/** The last `count` dates in New York, where the SEC's day is counted, newest first. */
function recentDates(count, now = new Date()) {
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(now);
  return Array.from({ length: count }, (_, i) => new Date(Date.parse(today) - i * 86_400_000).toISOString().slice(0, 10));
}

function demo() {
  const folder = join(fileURLToPath(new URL('..', import.meta.url)), 'test', 'filings');
  const entries = readdirSync(folder).filter((file) => file.endsWith('.xml')).map((file) => {
    const filing = parseFiling(readFileSync(join(folder, file), 'utf8'));
    const id = file.slice(0, -4).replace(/^(\d{10})(\d\d)(\d{6})$/, '$1-$2-$3');
    return { id, cik: filing.cik, name: filing.name, filed: filing.amendment ? '2026-12-04' : '2026-12-28', filing };
  });
  const report = buildReport({ judged: judgeAll(entries, new Set()), notes: [['Source', 'Demo: 9 real SEC filings from December 2026, chosen to show each kind of answer. The names of people were replaced']] });
  finish(report, 0, saveSpreadsheet('demo.xlsx', report.file));
}

/** The repository is public, so the full result is locked. Only the private key in the owner's private file opens it. */
async function leaveLocked(result) {
  if (!existsSync(PANEL_KEY)) return;
  mkdirSync(LOCKED, { recursive: true });
  save(join(LOCKED, `${result.runAt.slice(0, 19).replace(/:/g, '-')}.json`), JSON.stringify(await lock(JSON.stringify(result), readJson(PANEL_KEY))));
  for (const old of readdirSync(LOCKED).filter((name) => name.endsWith('.json')).sort().slice(0, -KEEP_RESULTS)) rmSync(join(LOCKED, old));
}

function finish({ count }, failed, file) {
  console.log(`\nCONFIRMED  ${count.confirmed}   the filing and an announcement agree\nANNOUNCED  ${count.announced}   announced, no filing found yet\nFILED      ${count.filed}   filing only\nREVIEW     ${count.review}   need your decision`);
  console.log(`LEFT OUT   ${count.no}   funds, property and others\nFAILED     ${failed}   will be tried again next run\nINVESTORS  ${count.investors}`);
  console.log(`\nSpreadsheet: ${file}`);
}

function publish(report, judged, dates, noList, listedKnown, looked) {
  if (!listedKnown) return console.log('Nothing published: without the stock market list, listed companies could be shown as startups.');
  const read = dates.filter((date) => !noList.includes(date) && judged.some((entry) => entry.listed === date)).sort();
  if (!read.length) return console.log('Nothing new to publish.');
  writeStore(STORE, mergeStore(readStore(STORE), judged, report.deals, looked));
  const before = readJson(COVERAGE, {});
  const from = [before.from, read[0]].filter(Boolean).sort()[0];
  const to = [before.to, read.at(-1)].filter(Boolean).sort().at(-1);
  save(COVERAGE, JSON.stringify({ from, to }) + '\n');
}

async function main() {
  if (args.includes('--demo')) return demo();
  const given = args.filter((arg) => !arg.startsWith('--')); // "npm start 3" and "npm start -- --days 3" both work
  const days = given.length ? Number(given[0]) : 7;
  if (!Number.isInteger(days) || days < 1 || days > 90) throw new Error('Use a whole number of days from 1 to 90, for example: npm start 3');

  const get = createClient(await contact());
  mkdirSync(RAW, { recursive: true });
  const state = readJson(STATE, { filings: {} });
  const saveState = () => save(STATE, JSON.stringify(state));
  const dates = recentDates(days);
  const problems = [];
  const noList = [], unread = [];
  let small = 0; // one news site that fails is shown, but the day still counts

  // 1. Find out which daily lists exist, then add every Form D in them to the queue.
  const listings = new Map();
  for (const date of dates) {
    const quarter = `${date.slice(0, 4)}/QTR${Math.ceil(Number(date.slice(5, 7)) / 3)}`;
    try {
      if (!listings.has(quarter)) listings.set(quarter, await get(`/Archives/edgar/daily-index/${quarter}/index.json`, (page) => page.includes('"directory"')));
      const file = `master.${date.replaceAll('-', '')}.idx`;
      if (!listings.get(quarter).includes(`"${file}"`)) {
        noList.push(date);
        continue;
      }
      const found = parseIndex(await get(`/Archives/edgar/daily-index/${quarter}/${file}`, isCompleteIndex));
      for (const entry of found) state.filings[entry.id] ??= { ...entry, tries: 0 };
      // The list's own date decides the period, so late filings are never skipped.
      for (const entry of found) state.filings[entry.id].listed = date;
      console.log(`${date}: ${found.length} Form D filings`);
    } catch (error) {
      if (error.status === 404 && date.slice(5) <= '01-07') noList.push(date); // a new quarter's folder may not exist yet
      else {
        unread.push(date);
        problems.push(`${date}: the daily list could not be read (${error.message})`);
      }
    }
  }
  saveState();

  // 2. Download what is missing, including anything that failed in an earlier run.
  const rawFile = (entry) => join(RAW, `${entry.id}.xml`);
  const missing = Object.values(state.filings).filter((entry) => !existsSync(rawFile(entry)));
  if (missing.length) console.log(`\nReading ${missing.length} filings...`);
  let failedInARow = 0;
  for (const [i, entry] of missing.entries()) {
    if (failedInARow >= 3) {
      problems.push(`Stopped early: 3 filings in a row failed. ${missing.length - i} filings are still waiting.`);
      break;
    }
    try {
      let page;
      try {
        page = await get(filingPath(entry), isCompleteFiling);
      } catch (error) {
        if (error.status !== 404) throw error;
        page = await get(fullTextPath(entry), isCompleteFiling);
      }
      save(rawFile(entry), page);
      delete entry.problem;
      failedInARow = 0;
    } catch (error) {
      entry.tries++;
      entry.problem = error.message;
      if (error.status !== 404) failedInARow++;
    }
    if ((i + 1) % 25 === 0 || i + 1 === missing.length) {
      saveState();
      console.log(`  ${i + 1} of ${missing.length}`);
    }
  }
  saveState();

  // 3. Companies on the stock market also file Form D. They are not startups.
  let listedCiks = new Set();
  let listedKnown = true;
  try {
    listedCiks = new Set(Object.values(JSON.parse(await get('/files/company_tickers.json', (page) => page.startsWith('{')))).map((c) => String(c.cik_str)));
  } catch (error) {
    listedKnown = false;
    problems.push(`The stock market list could not be read, so listed companies may appear as startups (${error.message})`);
  }

  // 4. Read every saved filing again and build the spreadsheet.
  const inPeriod = Object.values(state.filings).filter((entry) => dates.includes(entry.listed));
  const entries = [];
  const failed = Object.values(state.filings).filter((entry) => !existsSync(rawFile(entry))).map((entry) => ({ ...entry, problem: entry.problem ?? 'Not read yet' }));
  for (const entry of inPeriod) {
    if (!existsSync(rawFile(entry))) continue;
    try {
      entries.push({ ...entry, filing: parseFiling(readFileSync(rawFile(entry), 'utf8')) });
    } catch (error) {
      failed.push({ ...entry, problem: `Saved, but could not be understood: ${error.message}` });
    }
  }
  const failedInPeriod = failed.filter((entry) => dates.includes(entry.listed)).length;
  const balanced = entries.length + failedInPeriod === inPeriod.length;
  if (!balanced) problems.push('The counts do not add up. Please report this.');
  const notes = [
    ['Run at', new Date().toISOString()],
    ['Dates checked', `${dates.at(-1)} to ${dates[0]}`],
    ['No list published', noList.join(', ') || 'None'],
    ['About those dates', 'Normal for weekends, US holidays, and today before about 10 pm New York time'],
    ['Filings in the SEC lists', inPeriod.length],
    ['Read and judged', entries.length],
    ['Failed or waiting', failedInPeriod],
  ];
  const judged = judgeAll(entries, listedCiks);

  // 5. Look for announcements, websites and investors, and compare them with the filings.
  let result = null, rates = null, left = 0;
  const own = existsSync(PRIVATE) ? openDb(PRIVATE) : null;
  if (!args.includes('--sec-only')) {
    const web = createWeb(join(HOME, 'data', 'pages'), { minutes: Number(process.env.MINUTES) || Infinity });
    const mine = own?.firms.length ? makeList(own.firms, own.names) : readMyList(MY_INVESTORS);
    if (own || publishing) await web.get(ECB, { days: 0.5 }).then(({ text }) => { rates = readEcb(text); }).catch((error) => notes.push(['Exchange rates', `Not refreshed (${error.message}). The saved rates are used`]));
    const inRun = new Set(inPeriod.map((entry) => entry.id));
    const saved = Object.values(state.filings).filter((entry) => !inRun.has(entry.id) && existsSync(rawFile(entry)) && Date.parse(entry.filed) > Date.now() - 90 * 86_400_000).flatMap((entry) => {
      try { return [{ ...entry, filing: parseFiling(readFileSync(rawFile(entry), 'utf8')) }]; } catch { return []; }
    });
    result = await enrich({ judged, earlier: judgeAll(saved, listedCiks), web, mine, raises: own?.raises.filter((r) => r.decision !== 'no') ?? [], partners: own?.people.length ? indexPeople(own.people) : null, newsBack: own?.raises.length ? 3 : publishing ? 10 : 45, sec: get, start: dates.at(-1), today: dates[0] });
    for (const { source, problem, listed, read, deals } of result.news.results) {
      notes.push([`Source: ${source}`, `${listed} articles seen, ${read} read, ${deals} raises${problem ? `. PROBLEM: ${problem}` : ''}`]);
      if (problem) small++;
      if (problem) problems.push(listed ? `Part of ${source} could not be read (${problem})` : `${source} could not be read (${problem}). The other sources were used`);
    }
    notes.push(['Your investor list', mine.size ? `${mine.size} firms` : 'Not added. See README, "Your private data"']);
    notes.push(['Web pages', `${web.count.read} read, ${web.count.copies} taken from saved copies`]);
    left = web.count.left;
    if (left) notes.push(['Time was up', `${left} pages were left for the next run, which continues from here`]);
    if (web.refused.size) notes.push(['Sites that refuse programs', [...web.refused.keys()].join(', ')]);
  }
  notes.push(...(problems.length ? problems : ['None']).map((problem) => ['Problem', problem]));
  const report = buildReport({ judged, result, failed, notes });
  const file = saveSpreadsheet(`funding-${dates[0]}.xlsx`, report.file);
  // "We looked for an announcement on this day" is only said when most news sources could be read and nothing was left over.
  const sources = result?.news.results ?? [], looked = sources.length && !left && sources.filter((s) => s.listed && !s.problem).length * 2 >= sources.length ? dates[0] : '';
  if (publishing) publish(report, judged, dates, noList, listedKnown, looked);
  finish(report, failed.length, file);
  // With --sec-only nothing was looked up, so those days still count as not collected.
  if (result) {
    const packed = { runAt: new Date().toISOString(), from: dates.at(-1), to: dates[0], missed: openDays({ dates, noList, unread, waiting: failed }), counts: report.count, problems, left, rates, sources: result.news.results, raises: report.deals.map(pack) };
    if (publishing) await leaveLocked(packed);
    if (own) {
      leaveInInbox(PRIVATE, packed);
      console.log('Also saved for the admin panel. Open it with: npm run admin');
    }
  }
  console.log(`Check: the SEC listed ${inPeriod.length} filings; ${entries.length} read + ${failedInPeriod} failed.`);
  for (const problem of problems) console.log(`PROBLEM: ${problem}`);
  if (left) console.log(`Time was up: ${left} pages were left for the next run.`);
  if (problems.length > small) process.exitCode = 1;
}

main().catch((error) => {
  console.error(`\nStopped: ${error.message}`);
  process.exitCode = 1;
});

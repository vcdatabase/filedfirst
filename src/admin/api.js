// Everything the panel can do, without a server, files or a screen. The same code runs on your computer (server.js) and in a web page (online.js).
import { lastCovered, missingDays } from '../coverage.js';
import { ROUNDS, WIDE, addDays, daysBetween, shortUsd } from '../intel/clean.js';
import { brief, briefHtml, briefSheet, investorBrief, investorHtml, investorSheet } from '../intel/brief.js';
import { createEngine } from '../intel/engine.js';
import { SHEET, takeIn, toSheetRow } from '../intel/intake.js';
import { changes, describe, investors, pairs, repeats, waking } from '../intel/market.js';
import { marketReport } from '../intel/report-page.js';
import { readCsv } from '../mylist.js';
import { nameKey } from '../names.js';
import { accuracy, pickChecks } from './accuracy.js';
import { PLAN, listings, perDay, posts } from './marketing.js';
import { drafts, KINDS } from './messages.js';
import { needs, ownRates, path as pathTo, totals } from './money.js';
import { investorsToCheck, jobs, ownList, seatsToCheck, tick, waiting } from './tasks.js';

export class Problem extends Error { constructor(message, status = 400) { super(message); this.status = status; } }
/** The SEC publishes each day's list at about 10 pm in New York. This is a little later, on this computer's clock. */
export const RUN_AT = new Date(Date.UTC(2026, 0, 15, 4, 45)).toTimeString().slice(0, 5);
export const localToday = () => new Intl.DateTimeFormat('en-CA').format(new Date());
const text = (value, max = 4000) => String(value ?? '').slice(0, max).trim();
const words = (value) => (Array.isArray(value) ? value : String(value ?? '').split(',')).map((v) => text(v, 120)).filter(Boolean);
const day = (value) => (/^\d{4}-\d\d-\d\d$/.test(value ?? '') ? value : '');
const number = (value) => (value === '' || value === null || value === undefined || !Number.isFinite(Number(value)) ? null : Number(value));
const oneOf = (options) => (value) => (options.includes(value) ? value : options[0]);
const webLink = (value) => (/^https?:\/\/\S+$/i.test(text(value, 500)) ? text(value, 500) : '');

// What each kind of record may hold. Anything else that is sent is ignored.
const MARKET = { sectors: words, places: words, stages: words, minUsd: number, maxUsd: number, keywords: words, exclude: words };
const RECORDS = {
  clients: { name: text, company: text, email: text, ...MARKET, gets: oneOf(['companies', 'investors', 'both']), every: oneOf(['week', 'month']), status: oneOf(['trial', 'active', 'paused', 'ended']), price: text, paidUntil: day, nextBrief: day, notes: text },
  leads: { name: text, company: text, link: webLink, email: text, kind: oneOf(KINDS), ...MARKET, stage: oneOf(['new', 'sent', 'replied', 'sample', 'client', 'no']), firstSent: day, next: day, notes: text },
  sales: { client: text, what: text, usd: number, date: day, paidOn: day, notes: text },
  todos: { title: text, notes: text, link: webLink, due: day, repeat: oneOf(['', 'daily', 'weekly', 'monthly']) },
};
const clean = (kind, input) => Object.fromEntries(Object.entries(RECORDS[kind]).filter(([field]) => field in input).map(([field, read]) => [field, read(input[field])]));

const light = (r) => ({ id: r.id, name: r.name, website: r.website, amount: r.amount || shortUsd(r.usd), round: r.round, date: r.date, status: r.status, hq: r.hq, why: r.why, needs: r.needs, decision: r.decision, sector: r.sector, investors: r.investors ?? [], added: r.added, about: r.about });

/**
 * db: from openDb, or the same shape in a browser.
 * runner: { online, state(), configured(), start(days), stop() } does the collecting. files: { place, save(name, content) } keeps finished briefs.
 */
export function createApi({ db, runner, files, today = localToday }) {
  const engine = createEngine(db), saved = (...names) => { engine.changed(); return db.save(...names); };

  /** Takes in one finished run of the scraper. */
  function take(result) {
    const change = takeIn(db, result);
    saved('raises', 'runs', 'settings');
    return change;
  }

  /** Back to the first day of the last month that nobody has collected, and one more, because the date in New York may differ from yours. */
  const daysToCollect = () => {
    const [first] = missingDays(db, addDays(today(), -29), addDays(today(), -1));
    // The first full run also looks at the last days of the sheet again, in case something was missed there.
    return Math.max(first ? daysBetween(first, today()) + 2 : 2, db.runs.some((r) => r.sources?.length) ? 0 : 10);
  };
  /** Your own results before this panel. Used until your own log has enough to replace them. */
  const history = { messages: 0, replies: 0, note: '', ...db.settings.history };
  const findRaise = (id) => db.raises.find((r) => r.id === id) ?? (() => { throw new Problem('This raise was not found', 404); })();
  const owner = () => ({ name: db.settings.name || '', site: db.settings.site || '', address: db.settings.address || '' });
  const findClient = (id) => db.clients.find((c) => c.id === id) ?? (() => { throw new Problem('This client was not found', 404); })();

  function makeBrief(input) {
    const client = input.client ? findClient(input.client) : { ...clean('clients', input), company: text(input.company) };
    const to = day(input.to) || today(), kind = input.kind === 'investors' ? 'investors' : 'companies', days = Math.min(365, Math.max(1, number(input.days) ?? (kind === 'investors' ? 180 : client.every === 'month' ? 31 : 7)));
    const sample = !client.id || client.status === 'trial', gaps = missingDays(db, addDays(to, 1 - days), to).filter((d) => d < today());
    const data = kind === 'investors' ? investorBrief(engine, client, { to, days }) : brief(engine, client, { to, days, today: today(), gaps });
    const inPeriod = db.raises.filter((r) => !r.decision && r.date >= data.from && r.date <= data.to).length;
    return { client, kind, data, gaps, waiting: inPeriod, html: (kind === 'investors' ? investorHtml : briefHtml)(data, owner(), { sample }), sheet: () => (kind === 'investors' ? investorSheet : briefSheet)(data) };
  }

  function market(query) {
    const { usable } = engine.get(), last = usable.reduce((max, r) => (r.date > max ? r.date : max), ''), to = day(query.to) || last, from = day(query.from) || `${to.slice(0, 4)}-01-01`;
    const wanted = usable.filter((r) => (!query.sector || r.sectors.includes(query.sector)) && (!query.region || r.region === query.region || r.country === query.region) && (!query.stage || r.stage === query.stage));
    const list = wanted.filter((r) => r.date >= from && r.date <= to), middle = addDays(from, Math.floor(daysBetween(from, to) / 2)), who = investors(list, to);
    const moves = changes(list.filter((r) => r.date > middle), list.filter((r) => r.date <= middle));
    const { biggest, cities, ...facts } = describe(list);
    return {
      from, to, middle, ...facts, cities: cities.slice(0, 10), biggest: biggest.slice(0, 8).map(light), investors: who.slice(0, 25), waking: waking(who).slice(0, 8), changes: moves, pairs: pairs(list, 4).slice(0, 10).map(({ a, b, count }) => ({ a, b, count })),
      repeats: repeats(list).slice(0, 10).map((c) => ({ name: c.name, days: c.days, rounds: c.rounds.map((r) => ({ round: r.stage === 'Not stated' ? '' : r.stage, amount: r.amount, date: r.date })) })), all: usable.length, last, gaps: missingDays(db, from, to),
    };
  }

  // ---------- What the panel can ask for ----------
  const GET = {
    home: () => ({
      today: today(), jobs: jobs(db, today(), runner.online), own: ownList(db, today()), lastRun: db.runs.length ? { ...db.runs.at(-1), through: lastCovered(db.runs.at(-1)) } : null, running: runner.state().running, online: runner.online, autoRun: db.settings.autoRun ? db.settings.autoRunAt || RUN_AT : '', configured: runner.configured(),
      counts: { raises: db.raises.filter((r) => r.decision !== 'no').length, firms: db.firms.length, clients: db.clients.filter((c) => c.status === 'active').length, leads: db.leads.filter((l) => !['client', 'no'].includes(l.stage)).length }, money: totals(db.sales), accuracy: accuracy(db.checks),
    }),
    raises: (q) => {
      const views = { ...waiting, all: (r) => r.decision !== 'no', no: (r) => r.decision === 'no' }, ask = text(q.q, 100).toLowerCase(), view = views[q.view] ?? views.all;
      const items = engine.get().raises.filter((r) => view(r) && (!ask || `${r.name} ${(r.investors ?? []).join(' ')} ${r.hq} ${r.sector} ${r.website}`.toLowerCase().includes(ask))).sort((a, b) => b.date.localeCompare(a.date) || (b.usd ?? 0) - (a.usd ?? 0));
      const page = Math.max(0, number(q.page) ?? 0), size = 100;
      return { total: items.length, page, size, items: items.slice(page * size, (page + 1) * size).map(light), counts: Object.fromEntries(Object.entries(views).map(([name, test]) => [name, db.raises.filter(test).length])) };
    },
    raise: (q) => {
      const raise = findRaise(q.id), ready = engine.get().byId.get(raise.id), { score, reasons, notes } = engine.score(ready, today());
      return { ...raise, usd: ready.usd, score, reasons, notes, others: engine.get().raises.filter((r) => r.id !== raise.id && r.company === ready.company && r.decision !== 'no').map(light) };
    },
    /** The whole investor list, busiest first, with the raises each firm took part in. */
    firmlist: ({ q = '' }) => {
      const asked = q.toLowerCase().split(/\s+/).filter(Boolean), deals = new Map();
      for (const r of engine.get().usable) for (const b of r.backers) deals.set(b.id, [...(deals.get(b.id) ?? []), r]);
      const items = db.firms.filter((f) => { const all = `${f.name} ${f.offices ?? ''} ${f.stages ?? ''} ${f.sectors ?? ''} ${f.geography ?? ''}`.toLowerCase(); return asked.every((w) => all.includes(w)); }).map((f) => ({ f, own: deals.get(f.id) ?? [] })).sort((a, b) => b.own.length - a.own.length || a.f.name.localeCompare(b.f.name));
      return { total: items.length, items: items.slice(0, 60).map(({ f, own }) => ({ name: f.name, website: f.website, linkedin: f.linkedin, about: f.about, offices: f.offices, stages: f.stages, sectors: f.sectors, cheque: f.cheque, count: own.length, latest: [...own].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 5).map((r) => ({ id: r.id, name: r.name, amount: r.amount || shortUsd(r.usd), date: r.date })) })) };
    },
    investors: () => ({ names: investorsToCheck(db), seats: seatsToCheck(db), firms: db.firms.length, added: db.firms.filter((f) => f.status === 'New'), sheet: db.settings.investorSheet || 'your investor sheet' }),
    firms: (q) => { const ask = nameKey(q.q); return ask.length < 2 ? [] : db.firms.filter((f) => nameKey(f.name).includes(ask)).sort((a, b) => a.name.length - b.name.length).slice(0, 12).map(({ id, name, website }) => ({ id, name, website })); },
    market,
    lists: () => {
      const { usable } = engine.get(), all = describe(usable);
      return { sectors: all.sectors.filter((s) => s.count >= 5).map((s) => s.name).sort((a, b) => a.localeCompare(b)), wide: [...WIDE], regions: all.regions.map((r) => r.name), countries: all.countries.filter((c) => c.count >= 5).map((c) => c.name), stages: ROUNDS.filter((r) => !['Other', 'Not stated', 'Bridge'].includes(r)), kinds: KINDS };
    },
    clients: () => ({ clients: db.clients, briefs: db.briefs.slice(-40).reverse() }),
    leads: () => ({ leads: db.leads, rates: ownRates(db.leads), history, sentToday: db.leads.filter((l) => l.firstSent === today()).length }),
    drafts: (q) => drafts(db.leads.find((l) => l.id === q.lead) ?? clean('leads', q), engine, today(), { price: db.settings.priceText }),
    brief: (q) => { const b = makeBrief(q); return { kind: b.kind, market: b.data.market, from: b.data.from, to: b.data.to, count: b.data.count, gaps: b.gaps, waiting: b.waiting, html: b.html }; },
    money: () => {
      const own = ownRates(db.leads), plan = { goal: 10000, by: addDays(today(), 90), messagesADay: 20, price: 49, months: 2, ...db.settings.plan }, replyRate = own.replyRate ?? plan.replyRate ?? (history.messages ? history.replies / history.messages : 0.1), buyRate = own.buyRate ?? plan.buyRate ?? 0.05, all = totals(db.sales);
      return { sales: [...db.sales].sort((a, b) => b.date.localeCompare(a.date)), totals: all, plan: { ...plan, replyRate, buyRate }, own, history, path: pathTo({ ...plan, replyRate, buyRate }, all.paid, today()), offers: needs(Math.max(0, plan.goal - all.paid), plan.months, db.settings.offers), perDay: perDay(plan.daily ?? 500, db.settings.offers ?? []), past: db.settings.past ?? null };
    },
    marketing: () => ({ posts: posts(engine, today()).map((p) => ({ ...p, posted: db.settings.posted?.[p.id] ?? '' })), places: listings(engine), plan: PLAN.map(([day, title, notes, link]) => ({ day, title, notes, link })), started: db.settings.planStarted ?? '' }),
    checks: () => ({ facts: pickChecks(db, 10), accuracy: accuracy(db.checks) }),
    run: () => ({ ...runner.state(), online: runner.online, runs: db.runs.slice(-15).reverse(), days: daysToCollect(), configured: runner.configured() }),
    settings: () => ({ name: owner().name, email: db.settings.email ?? '', site: owner().site, address: owner().address, priceText: db.settings.priceText ?? '', messagesADay: db.settings.messagesADay ?? 10, autoRun: Boolean(db.settings.autoRun), autoRunAt: db.settings.autoRunAt || RUN_AT, configured: runner.configured(), folder: files.place }),
  };

  const POST = {
    raise: (b) => {
      const raise = findRaise(b.id);
      if (b.fields) {
        const allowed = { name: text, website: webLink, round: text, amount: text, investors: words, lead: words, sector: text, hq: text, date: day, about: text, linkedin: webLink, founded: text, careers: webLink, press: webLink };
        for (const [field, read] of Object.entries(allowed)) if (field in b.fields) raise[field] = read(b.fields[field]);
        if (!raise.name || !raise.date) throw new Problem('A raise needs a name and a date');
      }
      if ('decision' in b) Object.assign(raise, { decision: ['yes', 'no'].includes(b.decision) ? b.decision : '', decidedAt: today(), reason: text(b.reason, 200) });
      saved('raises');
      return { ok: true };
    },
    copy: () => {
      const rows = db.raises.filter(waiting.copy).sort((a, b) => a.date.localeCompare(b.date)), cell = (value) => value.replace(/[\t\r\n]+/g, ' ').replace(/^(?=[=+\-@])/, "'"); // a cell must never start a formula
      return { sheet: db.settings.sheet || 'your main sheet', ids: rows.map((r) => r.id), columns: SHEET.map(([title]) => title), text: rows.map((r) => toSheetRow(r).map(cell).join('\t')).join('\n') };
    },
    copied: (b) => { const ids = new Set(b.ids ?? []); for (const r of db.raises) if (ids.has(r.id)) r.copiedAt = today(); saved('raises'); return { ok: true }; },
    investor: (b) => {
      const name = text(b.name, 200), key = nameKey(name), answer = b.answer;
      if (!key) throw new Problem('The name is empty');
      if (answer === 'firm') {
        if (!db.firms.some((f) => f.id === b.firmId)) throw new Problem('Choose a firm from your list');
        db.names[key] = b.firmId;
      } else if (answer === 'new') {
        const website = webLink(b.website), id = website ? new URL(website).hostname.replace(/^www\./, '') : key, known = db.firms.find((f) => f.id === id);
        if (!known) db.firms.push({ id, name, website, linkedin: webLink(b.linkedin), about: '', status: 'New', added: today() });
        db.names[key] = id;
      } else if (answer === 'person') db.settings.people = [...new Set([...(db.settings.people ?? []), key])]; // never asked about again
      else if (answer !== 'no') throw new Problem('Unknown answer');
      for (const raise of db.raises) for (const backer of raise.backersFound ?? []) if (nameKey(backer.name) === key) {
        backer.checked = answer;
        if (answer === 'no') for (const list of ['investors', 'lead', 'earlierBackers']) if (raise[list]) raise[list] = raise[list].filter((n) => nameKey(n) !== key);
      }
      saved('raises', 'firms', 'names', 'settings');
      return { ok: true };
    },
    seat: (b) => {
      const seat = findRaise(b.raiseId).board?.find((s) => s.person === b.person && s.firm === b.firm);
      if (!seat) throw new Problem('This board seat was not found', 404);
      seat.confirmed = Boolean(b.same);
      if (seat.confirmed) for (const other of findRaise(b.raiseId).board) if (other.person === b.person && other !== seat && other.confirmed === undefined) other.confirmed = false;
      saved('raises');
      return { ok: true };
    },
    record: (b) => {
      const { kind } = b;
      if (!Object.hasOwn(RECORDS, kind)) throw new Problem('Unknown list');
      const values = clean(kind, b.values ?? {}), old = b.id ? db[kind].find((item) => item.id === b.id) : null;
      if (b.id && !old) throw new Problem('It was not found', 404);
      const record = old ?? { id: db.newId(kind[0]), added: today() };
      Object.assign(record, values);
      if (!(record.name || record.title || record.client || record.company)) throw new Problem('Fill in the name first');
      if (kind === 'sales' && (!record.date || !(record.usd > 0))) throw new Problem('A sale needs a date and an amount');
      if (kind === 'leads' && record.stage !== 'new' && record.stage !== 'no' && !record.firstSent) record.firstSent = today();
      if (!old) db[kind].push(record);
      db.save(kind);
      return record;
    },
    remove: (b) => {
      if (!Object.hasOwn(RECORDS, b.kind)) throw new Problem('Unknown list');
      const at = db[b.kind].findIndex((item) => item.id === b.id);
      if (at < 0) throw new Problem('It was not found', 404);
      const [gone] = db[b.kind].splice(at, 1);
      db.save(b.kind);
      return gone; // the panel can put it back
    },
    restore: (b) => {
      if (!Object.hasOwn(RECORDS, b.kind) || !b.item?.id || db[b.kind].some((item) => item.id === b.item.id)) throw new Problem('It cannot be put back');
      db[b.kind].push({ ...b.item, ...clean(b.kind, b.item) });
      db.save(b.kind);
      return { ok: true };
    },
    tick: (b) => {
      const todo = db.todos.find((t) => t.id === b.id);
      if (!todo) throw new Problem('It was not found', 404);
      tick(todo, Boolean(b.done), today());
      db.save('todos');
      return todo;
    },
    sent: (b) => {
      const lead = db.leads.find((l) => l.id === b.lead);
      if (!lead) throw new Problem('It was not found', 404);
      if (lead.stage === 'new') Object.assign(lead, { stage: 'sent', firstSent: today(), next: addDays(today(), 4) });
      else Object.assign(lead, { next: '', notes: [lead.notes, `${today()}: follow-up sent`].filter(Boolean).join('\n') }); // one follow-up, then stop
      db.save('leads');
      return lead;
    },
    importLeads: (b) => {
      const [head, ...rows] = readCsv(text(b.csv, 2_000_000)), title = (head ?? []).map((h) => h.toLowerCase().replace(/[^a-z]/g, '')), at = (...names) => title.findIndex((t) => names.includes(t));
      const name = at('name', 'fullname', 'buyername'), firstName = at('firstname'), lastName = at('lastname'), company = at('company', 'companyname', 'organization'), email = at('email', 'emailaddress', 'buyeremail', 'purchaseemail'), link = at('link', 'profile', 'url', 'linkedin', 'profileurl'), status = at('status'), note = title.findIndex((t) => /^(?:notes?|reply)/.test(t)), job = at('position', 'title', 'jobtitle');
      const STAGE = [[/bought/i, 'client'], [/link sent|sample/i, 'sample'], [/not raising|^no\b/i, 'no'], [/replied/i, 'replied'], [/^sent/i, 'sent']];
      if (name < 0 && firstName < 0 && email < 0) throw new Problem('The file needs a column called Name, First Name or Email');
      const known = new Set(db.leads.flatMap((l) => [l.email?.toLowerCase(), l.link, `${nameKey(l.name)}|${nameKey(l.company)}`]).filter(Boolean));
      let count = 0;
      for (const row of rows) {
        const read = (i) => (i >= 0 ? text(row[i], 300) : ''), lead = { name: read(name) || [read(firstName), read(lastName)].filter(Boolean).join(' '), company: read(company), email: read(email), link: webLink(read(link)), notes: [read(job), read(note)].filter(Boolean).join('. '), stage: STAGE.find(([rule]) => rule.test(read(status)))?.[1] ?? 'new' }, id = `${nameKey(lead.name)}|${nameKey(lead.company)}`;
        if (!(lead.name || lead.email) || [lead.email.toLowerCase(), lead.link, id].some((key) => key && key !== '|' && known.has(key))) continue;
        [lead.email.toLowerCase(), lead.link, id].filter(Boolean).forEach((key) => known.add(key));
        db.leads.push({ id: db.newId('l'), added: today(), kind: KINDS.includes(b.kind) ? b.kind : 'founder', sectors: [], places: [], stages: [], next: '', firstSent: '', ...lead });
        count++;
      }
      db.save('leads');
      return { count, skipped: rows.length - count };
    },
    saveBrief: (b) => {
      const made = makeBrief(b), stem = `${made.data.to}-${made.kind}-${nameKey(made.client.company || made.client.name || made.data.market).replace(/ /g, '-').slice(0, 60) || 'brief'}`;
      files.save(`${stem}.html`, made.html);
      files.save(`${stem}.xlsx`, made.sheet());
      db.briefs.push({ id: db.newId('b'), client: made.client.id ?? '', name: made.client.company || made.client.name || made.data.market, kind: made.kind, on: today(), from: made.data.from, to: made.data.to, count: made.data.count, files: [`${stem}.html`, `${stem}.xlsx`] });
      db.save('briefs');
      return { files: [`${stem}.html`, `${stem}.xlsx`], folder: files.place };
    },
    briefSent: (b) => { const client = findClient(b.client); client.lastBrief = today(); client.nextBrief = addDays(client.nextBrief && client.nextBrief > addDays(today(), -7) ? client.nextBrief : today(), client.every === 'month' ? 30 : 7); db.save('clients'); return client; },
    saveMarket: (b) => {
      const facts = market(b), name = `${facts.to}-market-${nameKey([b.sector, b.region, b.stage].filter(Boolean).join(' ') || 'all').replace(/ /g, '-')}.html`;
      files.save(name, marketReport(facts, b, owner()));
      return { files: [name], folder: files.place };
    },
    check: (b) => {
      if (!['right', 'wrong', 'unclear'].includes(b.answer)) throw new Problem('Unknown answer');
      findRaise(b.raiseId);
      db.checks.push({ raiseId: b.raiseId, column: text(b.column, 60), value: text(b.value, 500), answer: b.answer, on: today() });
      db.save('checks');
      return accuracy(db.checks);
    },
    posted: (b) => { db.settings.posted = { ...db.settings.posted, [text(b.id, 40)]: b.on === false ? '' : today() }; db.save('settings'); return { ok: true }; },
    /** Puts the first two weeks on the owner's own list, with dates from today. */
    startPlan: () => {
      if (db.settings.planStarted) throw new Problem('The plan has started already. Its steps are on the Today page.');
      for (const [day, title, notes, link] of PLAN) db.todos.push({ id: db.newId('t'), added: today(), title, notes, link, due: addDays(today(), day), repeat: '', done: '' });
      db.settings.planStarted = today();
      db.save('todos', 'settings');
      return { count: PLAN.length };
    },
    plan: (b) => {
      const read = { goal: number, daily: number, by: day, messagesADay: number, price: number, months: number, replyRate: number, buyRate: number };
      db.settings.plan = { ...db.settings.plan, ...Object.fromEntries(Object.entries(read).filter(([k]) => k in b && read[k](b[k]) !== null && read[k](b[k]) !== '').map(([k, f]) => [k, f(b[k])])) };
      db.save('settings');
      return { ok: true };
    },
    run: async (b) => { await runner.start(Math.min(90, Math.max(1, Math.round(number(b.days) ?? daysToCollect())))); return { ok: true }; },
    stop: () => { runner.stop(); return { ok: true }; },
    settings: (b) => {
      const s = db.settings;
      for (const field of ['name', 'email', 'address', 'priceText', 'autoRunAt']) if (field in b) s[field] = text(b[field], 300);
      if ('site' in b) s.site = webLink(b.site);
      if ('messagesADay' in b) s.messagesADay = Math.min(25, Math.max(0, number(b.messagesADay) ?? 10));
      if ('autoRun' in b) s.autoRun = Boolean(b.autoRun);
      if (s.name && /^\S+@\S+\.\S+$/.test(s.email ?? '')) s.contact = `${s.name} ${s.email}`;
      db.save('settings');
      return { ok: true };
    },
  };

  return { GET, POST, take, daysToCollect };
}

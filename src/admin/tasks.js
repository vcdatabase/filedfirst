// Works out what only the owner can do today, from the state of the database. Everything else runs by itself.
import { missingDays } from '../coverage.js';
import { addDays, daysBetween } from '../intel/clean.js';
import { niceDate } from '../intel/signals.js';
import { nameKey } from '../names.js';
import { accuracy } from './accuracy.js';

const plural = (n, one, many = one + 's') => `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`;
export const waiting = {
  decide: (r) => r.needs === 'decision' && !r.decision,
  approve: (r) => r.needs === 'approval' && !r.decision,
  copy: (r) => r.decision === 'yes' && r.origin !== 'sheet' && !r.copiedAt,
};

/** Investor names the scraper found that a person should look at once. */
export function investorsToCheck(db) {
  const found = new Map();
  const people = new Set(db.settings.people ?? []); // names you said are persons, not firms
  for (const raise of db.raises) {
    if (raise.decision === 'no') continue;
    for (const backer of raise.backersFound ?? []) {
      if (backer.checked || /^In your list/.test(backer.match) || people.has(nameKey(backer.name))) continue;
      const key = backer.name.toLowerCase(), item = found.get(key) ?? { ...backer, maybe: backer.match.startsWith('Maybe') ? backer.match.replace(/^Maybe in your list as:\s*/, '').split(' / ') : [], raises: [] };
      item.website ||= backer.website;
      item.linkedin ||= backer.linkedin;
      item.raises.push({ id: raise.id, name: raise.name, role: backer.role, sentence: backer.sentence, url: backer.url });
      found.set(key, item);
    }
  }
  return [...found.values()].sort((a, b) => b.maybe.length - a.maybe.length || b.raises.length - a.raises.length || a.name.localeCompare(b.name));
}

export const seatsToCheck = (db) => db.raises.flatMap((raise) => (raise.decision === 'no' ? [] : (raise.board ?? []).filter((seat) => seat.confirmed === undefined).map((seat) => ({ raiseId: raise.id, company: raise.name, companySite: raise.website, filing: raise.filing?.url ?? '', ...seat }))));

export const nextBriefDate = (client, today) => client.nextBrief || today;
const GOAL = 10; // first messages a day. Personal ones: quality beats volume

/** minutes: a rough time for one person, so the day can be planned. online: GitHub collects, and the panel is a page in the owner's Claude account. */
export function jobs(db, today, online = false) {
  const list = [], add = (job) => job.count > 0 && list.push(job);
  // Today's filings come out late in the evening in New York, so today is not counted as missing. GitHub needs a few hours more.
  const missing = db.settings.autoRun && !online ? [] : missingDays(db, addDays(today, -13), addDays(today, online ? -2 : -1));
  const which = `${plural(missing.length, 'day')} of the last two weeks ${missing.length === 1 ? 'is' : 'are'} not collected yet, the first on ${missing.length ? niceDate(missing[0]) : ''}.`;
  if (missing.length && online) list.push({ id: 'run', count: 1, title: 'Look at the daily run', text: `${which} GitHub collects them every night once the website is live. Open Run to see the last result.`, open: 'run', minutes: 1 });
  else if (missing.length) list.push({ id: 'run', count: 1, title: 'Collect new raises', text: `${which} One click; it works by itself after that.`, open: 'run', minutes: 1 });

  const decide = db.raises.filter(waiting.decide).length, approve = db.raises.filter(waiting.approve).length, copy = db.raises.filter(waiting.copy).length;
  add({ id: 'approve', count: approve, title: `Approve ${plural(approve, 'new raise')}`, text: 'The sources agree or the filing is clear. Check the name and approve. Clients never see a raise before this.', open: 'raises/approve', minutes: Math.ceil(approve * 0.5) });
  add({ id: 'decide', count: decide, title: `Decide on ${plural(decide, 'doubtful raise')}`, text: 'The tool found a doubt and says what it is. You decide if it is a startup raising equity.', open: 'raises/decide', minutes: decide });
  add({ id: 'copy', count: copy, title: `Paste ${plural(copy, 'approved row')} into your main sheet`, text: 'One click copies them in the column order of your sheet.', open: 'raises/copy', minutes: 2 });

  const seats = seatsToCheck(db).length, investors = investorsToCheck(db).length;
  add({ id: 'seats', count: seats, title: `Confirm ${plural(seats, 'board seat')}`, text: 'A director has the same name as a partner in your list. Is it the same person?', open: 'investors/seats', minutes: seats });
  add({ id: 'investors', count: investors, title: `Check ${plural(investors, 'investor name')}`, text: 'New to your list, or written in a different way.', open: 'investors/names', minutes: Math.ceil(investors * 0.5) });

  const due = db.clients.filter((c) => ['active', 'trial'].includes(c.status) && nextBriefDate(c, today) <= today);
  add({ id: 'briefs', count: due.length, title: `Send ${plural(due.length, 'brief')}`, text: due.map((c) => c.company || c.name).join(', '), open: 'clients', minutes: due.length * 10 });
  const follow = db.leads.filter((l) => l.next && l.next <= today && !['client', 'no'].includes(l.stage));
  add({ id: 'follow', count: follow.length, title: `Follow up with ${plural(follow.length, 'person', 'people')}`, text: follow.slice(0, 4).map((l) => l.name).join(', ') + (follow.length > 4 ? ` and ${follow.length - 4} more` : ''), open: 'leads', minutes: follow.length * 3 });
  const sentToday = db.leads.filter((l) => l.firstSent === today).length, goal = Number(db.settings.messagesADay ?? GOAL), left = Math.max(0, goal - sentToday), ready = db.leads.filter((l) => l.stage === 'new').length;
  if (left && ready) list.push({ id: 'write', count: Math.min(left, ready), title: `Send ${plural(Math.min(left, ready), 'first message')}`, text: 'Each draft is written from real raises in that person\'s market. Read it, change it, send it yourself.', open: 'leads', minutes: Math.min(left, ready) * 4 });
  else if (left && !ready) list.push({ id: 'find', count: left, title: `Find ${plural(left, 'person', 'people')} who sell to startups`, text: 'Recruiters, agencies and software sellers. Add them under Leads with their market.', open: 'leads', minutes: left * 3 });

  const unpaid = db.sales.filter((s) => !s.paidOn && daysBetween(s.date, today) >= 7);
  add({ id: 'unpaid', count: unpaid.length, title: `Ask about ${plural(unpaid.length, 'unpaid invoice')}`, text: unpaid.map((s) => s.client).join(', '), open: 'money', minutes: unpaid.length * 3 });
  const ending = db.clients.filter((c) => c.status === 'active' && c.paidUntil && c.paidUntil >= today && c.paidUntil <= addDays(today, 7));
  add({ id: 'renew', count: ending.length, title: `Renew ${plural(ending.length, 'client')}`, text: ending.map((c) => `${c.company || c.name} until ${niceDate(c.paidUntil)}`).join(', '), open: 'clients', minutes: ending.length * 5 });

  const checkedThisWeek = db.checks.filter((c) => c.on > addDays(today, -7)).length, toCheck = Math.max(0, 10 - checkedThisWeek);
  if (toCheck && db.raises.some((r) => r.decision === 'yes' && r.origin !== 'sheet')) list.push({ id: 'accuracy', count: toCheck, title: `Check ${plural(toCheck, 'random fact')} at the source`, text: accuracy(db.checks).note, open: 'accuracy', minutes: toCheck });

  if (online && (!db.settings.savedCopy || daysBetween(db.settings.savedCopy, today) >= 30)) list.push({ id: 'save', count: 1, title: 'Save a copy of your data', text: 'Your data is in your Claude account. A copy on your computer helps if you ever delete something by mistake.', open: 'run', minutes: 1 });

  const failing = new Map();
  for (const run of db.runs.slice(-3)) for (const s of run.sources ?? []) if (s.problem && !s.listed) failing.set(s.source, (failing.get(s.source) ?? 0) + 1);
  const broken = [...failing].filter(([, times]) => times >= 3).map(([name]) => name);
  add({ id: 'sources', count: broken.length, title: `${plural(broken.length, 'source')} failed three times in a row`, text: `${broken.join(', ')}. The other sources still work. Send me the message on the Run page to get it fixed.`, open: 'run', minutes: 5 });
  return list;
}

export function ownList(db, today) {
  const open = db.todos.filter((t) => !t.done && !t.setup).sort((a, b) => (a.due || '9999').localeCompare(b.due || '9999'));
  return { now: open.filter((t) => !t.due || t.due <= today), later: open.filter((t) => t.due > today), setup: db.todos.filter((t) => t.setup), done: db.todos.filter((t) => t.done && !t.setup).slice(-10).reverse() };
}

/** A repeating job comes back on its next date when it is ticked. */
export function tick(todo, done, today) {
  if (!done) return Object.assign(todo, { done: '' });
  const step = { daily: 1, weekly: 7 }[todo.repeat];
  if (step) return Object.assign(todo, { due: addDays(todo.due && todo.due > today ? todo.due : today, step), lastDone: today });
  if (todo.repeat === 'monthly') {
    const from = new Date(`${todo.due || today}T00:00:00Z`), day = from.getUTCDate(), next = new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth() + 1, 1));
    next.setUTCDate(Math.min(day, new Date(Date.UTC(next.getUTCFullYear(), next.getUTCMonth() + 1, 0)).getUTCDate()));
    return Object.assign(todo, { due: next.toISOString().slice(0, 10), lastDone: today });
  }
  return Object.assign(todo, { done: today });
}

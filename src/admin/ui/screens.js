// The nine screens. Each function returns what goes on the page.
import { act, date, days as dayNames, dialog, dollars, extras, form, get, go, h, home, link, notice, onKeys, openFile, percent, plural, post, put, short, show } from './app.js';
import { bars, columns, monthName } from './charts.js';

let lists = null;
const options = async () => (lists ??= await get('lists'));
const again = () => show({ keepPlace: true });
const title = (text, sub, ...actions) => [h('div', { class: 'top' }, h('h1', {}, text), h('div', { class: 'actions' }, actions)), sub && h('p', { class: 'sub' }, sub)];
const tabs = (base, items, here) => h('div', { class: 'tabs' }, items.map(([id, text, count]) => h('a', { href: `#${base}/${id}`, 'aria-current': id === here ? 'page' : undefined }, text, ' ', count !== undefined && h('b', {}, count.toLocaleString('en-US')))));
const hours = (minutes) => (minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)} h${minutes % 60 ? ` ${minutes % 60} min` : ''}`);
const money = (r) => [r.amount || short(r.usd), r.round].filter(Boolean).join(' ') || 'Amount not stated';

// ---------- Today ----------
async function today() {
  const { jobs, own, lastRun, running, autoRun, counts, money: cash, accuracy } = home, total = jobs.reduce((sum, job) => sum + job.minutes, 0);
  const tick = (todo) => act(async () => { const done = !todo.done; await post('tick', { id: todo.id, done }); notice(todo.repeat && done ? 'Done. It comes back on its next date.' : done ? 'Done' : 'Back on the list'); await again(); });
  const item = (todo) => h('li', { class: todo.done ? 'done' : '' }, h('input', { type: 'checkbox', checked: Boolean(todo.done), 'aria-label': todo.title, onChange: () => tick(todo) }), h('div', {}, h('b', {}, todo.title), todo.notes && h('p', { class: 'soft', style: 'margin:.15rem 0 0' }, todo.notes), h('div', { class: 'soft' }, todo.link && (todo.link.startsWith('#') ? h('a', { href: todo.link }, 'Open') : link(todo.link, 'Open the page')), todo.due && ` ${todo.link ? '  ' : ''}Due ${date(todo.due)}`, todo.repeat && `, ${todo.repeat}`)), !todo.setup && h('button', { class: 'text', onClick: () => act(async () => { const gone = await post('remove', { kind: 'todos', id: todo.id }); await again(); notice('Removed', { undo: async () => { await post('restore', { kind: 'todos', item: gone }); await again(); } }); }) }, 'Remove'));
  const newTitle = h('input', { 'aria-label': 'What do you need to do?', placeholder: 'What do you need to do?' }), newDue = h('input', { type: 'date', 'aria-label': 'Due date' }), repeat = h('select', { 'aria-label': 'Repeat', style: 'margin:0;width:9rem' }, [['', 'Once'], ['daily', 'Every day'], ['weekly', 'Every week'], ['monthly', 'Every month']].map(([v, t]) => h('option', { value: v }, t)));
  const add = () => act(async () => { await post('record', { kind: 'todos', values: { title: newTitle.value, due: newDue.value, repeat: repeat.value } }); await again(); });
  newTitle.addEventListener('keydown', (e) => { if (e.key === 'Enter') add(); });
  const left = own.setup.filter((t) => !t.done), when = new Date(`${home.today}T00:00:00Z`).toLocaleDateString('en-US', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
  return [
    ...title(when, jobs.length ? `${plural(jobs.length, 'job')} only you can do, about ${hours(total)}. Everything else runs by itself.` : 'Nothing is waiting for you.'),
    h('ul', { class: 'jobs' }, jobs.map((job) => h('li', {}, h('div', {}, h('strong', {}, job.title), h('p', {}, job.text)), h('span', { class: 'soft num minutes' }, hours(job.minutes)), h('a', { class: `button ${job === jobs[0] ? '' : 'plain'}`, href: `#${job.open}`, 'aria-label': `Open: ${job.title}` }, 'Open')))),
    h('div', { class: 'two' },
      h('section', {}, h('h2', {}, 'Your own list'), own.now.length + own.later.length ? h('ul', { class: 'todo' }, own.now.map(item), own.later.map(item)) : h('p', { class: 'soft' }, 'Add anything you need to remember. It can repeat every day, week or month.'),
        h('div', { class: 'add', style: 'flex-wrap:wrap' }, h('div', { style: 'flex:1 1 14rem' }, newTitle), newDue, repeat, h('button', { class: 'plain', onClick: add }, 'Add')),
        own.done.length > 0 && h('details', { style: 'margin-top:1rem' }, h('summary', {}, `Done lately (${own.done.length})`), h('ul', { class: 'todo' }, own.done.map(item)))),
      h('section', {}, h('h2', {}, 'Runs by itself'),
        h('p', {}, running ? 'Collecting new raises now. ' : lastRun ? `Last collected${lastRun.through ? ` up to ${date(lastRun.through)}` : ''}: ${plural(lastRun.added ?? 0, 'new raise')}${lastRun.matched ? `, ${lastRun.matched} matched to your sheet` : ''}. ` : 'Nothing collected yet. ', h('a', { href: '#run' }, running ? 'Watch it' : 'Details')),
        h('p', {}, home.online ? 'GitHub collects new raises every night, once the website is live.' : autoRun ? `Collects every day at ${autoRun} while this panel is open.` : 'Daily collection is off.'),
        h('p', {}, accuracy.note), h('p', {}, cash.paid ? `${dollars(cash.paid)} received so far.` : 'No sale is logged yet.'), h('p', { class: 'soft' }, `${counts.raises.toLocaleString('en-US')} raises and ${counts.firms.toLocaleString('en-US')} investors in your private database.`))),
    own.setup.length > 0 && h('section', {}, h('h2', {}, left.length ? `Set up once (${left.length} left)` : 'Set up once'), left.length ? h('ul', { class: 'todo', style: 'max-width:52rem' }, left.map(item)) : h('p', { class: 'soft' }, 'All done.'), own.setup.length > left.length && h('details', {}, h('summary', {}, `Finished (${own.setup.length - left.length})`), h('ul', { class: 'todo' }, own.setup.filter((t) => t.done).map(item)))),
  ];
}

// ---------- Raises ----------
const FIELDS = [['amount', 'Amount', ['funding_amount', 'amount_filed_usd']], ['round', 'Round', ['funding_round']], ['investors', 'Investors', ['lead_investor', 'investors']], ['date', 'Date', ['announcement_date', 'first_sale_date']], ['hq', 'Place', ['headquarters']], ['website', 'Website', ['startup_website']], ['about', 'What it does', ['startup_description']], ['sector', 'Sectors', ['sector']], ['linkedin', 'LinkedIn', ['startup_linkedin_url']], ['careers', 'Jobs page', ['careers_url']], ['founded', 'Founded', ['founded_year']]];

function raiseDetail(raise, { decided, embedded }) {
  const proofOf = (columns) => (raise.evidence ?? []).filter((e) => columns.includes(e.column));
  const value = (field) => { const v = raise[field]; return Array.isArray(v) ? v.join(', ') : ['website', 'linkedin', 'careers'].includes(field) ? link(v) : field === 'date' ? date(v) : v; };
  const f = raise.filing;
  const edit = () => {
    const inputs = form([['name', 'Company'], ['website', 'Website'], ['amount', 'Amount', 'text', [], 'As in your sheet, for example $12M'], ['round', 'Round'], ['date', 'Date', 'date'], ['hq', 'Place'], ['investors', 'Investors', 'text', [], 'Separate with commas'], ['lead', 'Lead investor'], ['sector', 'Sectors'], ['founded', 'Founded'], ['linkedin', 'LinkedIn'], ['careers', 'Jobs page'], ['press', 'Announcement'], ['about', 'What it does', 'long']], { ...raise, investors: (raise.investors ?? []).join(', '), lead: (raise.lead ?? []).join(', ') });
    dialog(`Edit ${raise.name}`, inputs.node, (close) => [h('button', { onClick: () => act(async () => { await post('raise', { id: raise.id, fields: inputs.read() }); close(); notice('Saved'); await again(); }) }, 'Save'), h('button', { class: 'plain', onClick: close }, 'Cancel')]);
  };
  const decide = (decision, reason = '') => act(async () => {
    await post('raise', { id: raise.id, decision, reason });
    notice(decision === 'yes' ? `${raise.name} approved` : `${raise.name} left out`, { undo: async () => { await post('raise', { id: raise.id, decision: '' }); await again(); } });
    await decided?.();
  });
  if (!embedded) onKeys({});
  const open = !raise.decision && raise.origin !== 'sheet';
  if (open) onKeys({ y: () => decide('yes'), n: () => decide('no'), e: edit, ...(embedded && { l: () => decided?.(true) }) });
  return h('article', {},
    h('div', { class: 'top' }, h('div', {}, h('h2', { style: 'margin:0;font-size:1.5rem' }, raise.website ? link(raise.website, raise.name) : raise.name), h('p', { style: 'margin:.15rem 0 0;color:var(--ink)' }, money(raise), raise.hq && `, ${raise.hq}`), h('p', { class: `state ${raise.status}`, style: 'margin:.15rem 0 0' }, { Confirmed: 'Confirmed: the SEC filing and an announcement agree', Announced: 'Announced', Filed: 'Filed with the SEC, no announcement found', Review: 'Needs your decision' }[raise.status] ?? raise.status)), h('button', { class: 'plain', onClick: edit }, 'Edit', h('kbd', {}, 'E'))),
    open && raise.why && h('p', { class: 'question' }, raise.why),
    h('table', { class: 'ledger' }, h('thead', {}, h('tr', {}, h('th', {}, ''), h('th', {}, 'Value'), h('th', {}, 'What the source says'))), h('tbody', {}, FIELDS.map(([field, label, columnsOf]) => {
      const proof = proofOf(columnsOf), shown = value(field);
      return (shown || proof.length > 0) && h('tr', {}, h('th', { scope: 'row' }, label), h('td', {}, shown || h('span', { class: 'soft' }, 'Not stated')), h('td', {}, proof.slice(0, field === 'investors' ? 4 : 2).map((e) => h('div', {}, e.text, ' ', link(e.url, 'Source')))));
    }))),
    f && h('p', {}, h('strong', {}, 'SEC filing: '), [f.sold !== null && f.sold !== undefined && `${dollars(f.sold)} raised`, f.offered && `of ${dollars(f.offered)} offered`].filter(Boolean).join(' ') || 'amount unclear', f.investorCount && `, ${plural(Number(f.investorCount), 'investor')}`, f.firstSale && `, first sale ${date(f.firstSale)}`, f.securities && `, ${f.securities.toLowerCase()}`, f.legalName && `, filed as ${f.legalName.replace(/\.$/, '')}`, '. ', link(f.url, 'Open the filing')),
    raise.press && h('p', {}, h('strong', {}, 'Announcement: '), link(raise.press, raise.sources || 'Open'), raise.second && [' and ', link(raise.second, 'a second source')]),
    raise.earlierBackers?.length > 0 && h('p', {}, h('strong', {}, 'Backers from earlier rounds: '), raise.earlierBackers.join(', ')),
    raise.board?.length > 0 && h('p', {}, h('strong', {}, 'On the board: '), raise.board.filter((s) => s.confirmed !== false).map((s) => `${s.person}, ${s.confirmed ? '' : 'maybe '}${s.firm}`).join('; ') || 'nobody from your investor list'),
    raise.others?.length > 0 && h('p', {}, h('strong', {}, 'Also in your database: '), raise.others.map((o) => `${money(o)} on ${date(o.date)}`).join('; ')),
    raise.reasons.length > 0 && h('details', {}, h('summary', {}, `Why contact them now (priority ${raise.score} of 100)`), h('ul', { class: 'why' }, raise.reasons.map((r) => h('li', {}, `${r.text} (${r.points})`)), raise.notes.map((n) => h('li', {}, n)))),
    open ? h('div', { class: 'decide' }, h('button', { onClick: () => decide('yes') }, 'Approve', h('kbd', {}, 'Y')), h('button', { class: 'plain', onClick: () => decide('no') }, 'Leave out', h('kbd', {}, 'N')), embedded && h('button', { class: 'plain', onClick: () => decided(true) }, 'Later', h('kbd', {}, 'L')), h('span', { class: 'soft' }, 'Is it a private company that sold shares to investors?'))
      : raise.origin !== 'sheet' && h('div', { class: 'decide' }, h('span', {}, raise.decision === 'yes' ? 'You approved this.' : 'You left this out.'), h('button', { class: 'text', onClick: () => act(async () => { await post('raise', { id: raise.id, decision: '' }); await again(); }) }, 'Change')));
}

const later = new Set();
async function raises(view = '', id = '') {
  const first = await get('raises', { view: view || 'decide' });
  if (!view) return raises(first.counts.approve ? 'approve' : first.counts.decide ? 'decide' : 'all');
  if (view === 'one') return [h('p', {}, h('a', { href: '#raises/all' }, 'All raises')), raiseDetail(await get('raise', { id }), { decided: again })];
  const { counts } = first, head = [...title('Raises', 'Only what you approve goes into your sheet and to clients.'), tabs('raises', [['approve', 'Ready to approve', counts.approve], ['decide', 'Needs your decision', counts.decide], ['copy', 'To copy into your sheet', counts.copy], ['all', 'All', counts.all], ['no', 'Left out', counts.no]], view)];

  if (view === 'copy') {
    if (!counts.copy) return [...head, h('p', { class: 'empty' }, 'Nothing to copy. Approved raises appear here until you have pasted them.')];
    const rows = await post('copy');
    return [...head, h('p', { style: 'margin-top:1.25rem' }, `${plural(rows.ids.length, 'approved row')}, in the column order of ${rows.sheet}. Paste them in column A, below the last row.`),
      h('div', { class: 'actions' }, h('button', { onClick: (e) => act(async () => { await navigator.clipboard.writeText(rows.text); e.target.textContent = 'Copied. Now paste in your sheet'; }) }, `Copy ${plural(rows.ids.length, 'row')}`), h('button', { class: 'plain', onClick: () => act(async () => { await post('copied', { ids: rows.ids }); notice('Marked as pasted'); await again(); }) }, 'I have pasted them')),
      h('div', { class: 'scroll', style: 'margin-top:1.25rem' }, h('table', {}, h('thead', {}, h('tr', {}, [2, 4, 5, 6, 8, 9].map((i) => h('th', {}, rows.columns[i])))), h('tbody', {}, rows.text.split('\n').map((line) => line.split('\t')).map((cells) => h('tr', {}, [2, 4, 5, 6, 8, 9].map((i) => h(i === 2 ? 'th' : 'td', {}, cells[i])))))))];
  }
  if (view === 'approve' || view === 'decide') {
    const items = first.items.filter((r) => !later.has(r.id)).concat(first.items.filter((r) => later.has(r.id)));
    const list = view === 'decide' ? items : (await get('raises', { view })).items;
    if (!list.length) return [...head, h('p', { class: 'empty' }, view === 'decide' ? 'No doubts are waiting for you.' : 'Nothing to approve. New raises appear here after each collection.')];
    const chosen = list.find((r) => r.id === id) ?? list[0], at = list.indexOf(chosen), next = list[at + 1] ?? list[at - 1];
    const detail = raiseDetail(await get('raise', { id: chosen.id }), { embedded: true, decided: async (postpone) => { if (postpone) later.add(chosen.id); const hash = `raises/${view}${next ? `/${next.id}` : ''}`; if (location.hash === `#${hash}`) await show(); else location.hash = hash; } });
    const picker = h('ul', { class: 'pick' }, list.map((r) => h('li', {}, h('button', { 'aria-current': r === chosen ? 'true' : undefined, onClick: () => go(`raises/${view}/${r.id}`) }, h('b', {}, r.name), money(r), r.hq && h('br'), r.hq.split(',')[0]))));
    queueMicrotask(() => picker.querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest' }));
    return [...head, h('div', { class: 'desk' }, picker, detail)];
  }
  // All raises, or those left out
  const box = h('div'), search = h('input', { type: 'search', value: id, placeholder: 'Company, investor, place or sector' });
  let page = 0;
  const fill = () => act(async () => {
    const data = await get('raises', { view, q: search.value, page });
    put(box, h('p', { class: 'soft' }, plural(data.total, 'raise')), h('div', { class: 'scroll' }, h('table', {}, h('thead', {}, h('tr', {}, ['Company', 'Raise', 'Date'].map((t) => h('th', {}, t)), ['Place', 'Investors'].map((t) => h('th', { class: 'wide' }, t)))), h('tbody', {}, data.items.map((r) => h('tr', {}, h('th', { scope: 'row' }, h('a', { href: `#raises/one/${r.id}` }, r.name)), h('td', {}, money(r)), h('td', {}, date(r.date)), h('td', { class: 'wide' }, r.hq), h('td', { class: 'wide' }, r.investors.slice(0, 4).join(', '), r.investors.length > 4 && ` and ${r.investors.length - 4} more`)))))),
      data.total > data.size && h('div', { class: 'actions', style: 'margin-top:1rem' }, h('button', { class: 'plain', disabled: page === 0, onClick: () => { page--; fill(); } }, 'Newer'), h('button', { class: 'plain', disabled: (page + 1) * data.size >= data.total, onClick: () => { page++; fill(); } }, 'Older'), h('span', { class: 'soft' }, `Page ${page + 1} of ${Math.ceil(data.total / data.size)}`)));
  });
  let wait;
  search.addEventListener('input', () => { clearTimeout(wait); wait = setTimeout(() => { page = 0; fill(); }, 200); });
  await fill();
  return [...head, h('div', { class: 'filters', style: 'margin-top:1.25rem' }, h('label', { style: 'max-width:28rem' }, 'Search', search)), box];
}

// ---------- Investors ----------
let firmsAsked = '';
async function investors(view = '') {
  const data = await get('investors'), here = view || (data.seats.length ? 'seats' : data.names.length ? 'names' : 'all');
  const head = [...title('Investors', `${data.firms.toLocaleString('en-US')} firms in your private list.`), tabs('investors', [['all', 'All firms', data.firms], ['seats', 'Board seats', data.seats.length], ['names', 'New names', data.names.length], ['added', 'To add to your master', data.added.length]], here)];
  const say = (work, done) => act(async () => { await work(); notice(done); await again(); });
  if (here === 'all') {
    const box = h('div', { role: 'status' }), input = h('input', { type: 'search', placeholder: 'fintech seed london', value: firmsAsked }), more = (f) => [f.stages && ['Rounds', f.stages], f.sectors && ['Sectors', f.sectors], f.cheque && ['Cheque', f.cheque], f.offices && ['Offices', f.offices]].filter(Boolean);
    const look = () => act(async () => {
      firmsAsked = input.value;
      const found = await get('firmlist', { q: firmsAsked });
      if (firmsAsked !== input.value) return;
      put(box, h('p', { class: 'soft' }, found.total > 60 ? `${plural(found.total, 'firm')}. The 60 with the most raises:` : plural(found.total, 'firm')), h('div', { class: 'scroll' }, h('table', {}, h('thead', {}, h('tr', {}, h('th', {}, 'Firm'), h('th', { class: 'num' }, 'Raises'), h('th', {}, 'Newest'), h('th', { class: 'wide' }, 'What it looks for'))), h('tbody', {}, found.items.map((f) => h('tr', {}, h('th', {}, f.name, h('div', { class: 'soft', style: 'font-weight:400' }, link(f.website), f.linkedin && [' ', link(f.linkedin, 'LinkedIn')])), h('td', { class: 'num' }, f.count), h('td', {}, f.latest.length ? f.latest.slice(0, 3).map((r) => h('div', {}, h('a', { href: `#raises/one/${r.id}` }, r.name), h('span', { class: 'soft' }, ` ${r.amount}`))) : h('span', { class: 'soft' }, 'None in your records')), h('td', { class: 'wide' }, more(f).map(([t, v]) => h('div', { class: 'soft' }, `${t}: ${v}`)))))))));
    });
    input.addEventListener('input', look);
    look();
    return [...head, h('label', { style: 'max-width:26rem;margin:1.25rem 0' }, 'Search by name, city, round or sector', input), box];
  }
  if (here === 'seats') return [...head, h('p', { class: 'sub', style: 'margin-top:1.25rem' }, 'A director in the filing has the same name as a partner in your list. If it is the same person, that firm backs the company. Clients see the firm only after you confirm it, and never the person.'),
    data.seats.length ? data.seats.map((s) => h('div', { class: 'box' }, h('h3', {}, `${s.person} is a director of ${s.company}. Does this person work at ${s.firm}?`), h('p', {}, `Your list has ${s.person}${s.title ? ` as ${s.title}` : ''} at ${s.firm}. `, s.doubt && h('strong', {}, `${s.doubt}. `)), h('p', {}, link(s.filing, 'SEC filing'), '  ', link(s.source, `${s.firm} page`), '  ', link(s.companySite, 'Company website'), '  ', link(`https://www.google.com/search?q=${encodeURIComponent(`"${s.company}" "${s.firm}"`)}`, 'Search both names')),
      h('div', { class: 'actions' }, h('button', { onClick: () => say(() => post('seat', { ...s, same: true }), `${s.firm} confirmed for ${s.company}`) }, 'Same person'), h('button', { class: 'plain', onClick: () => say(() => post('seat', { ...s, same: false }), 'Noted: someone else') }, 'Someone else')))) : h('p', { class: 'empty' }, 'No board seats to confirm.')];
  if (here === 'added') {
    const text = data.added.map((f) => [f.name, f.website, f.linkedin].join('\t')).join('\n');
    return [...head, data.added.length ? [h('p', { style: 'margin-top:1.25rem' }, `Firms you marked as new. Copy them into ${data.sheet} to research them.`), h('button', { onClick: () => act(async () => { await navigator.clipboard.writeText(text); notice('Copied: name, website, LinkedIn'); }) }, `Copy ${plural(data.added.length, 'firm')}`), h('table', { style: 'margin-top:1rem' }, h('tbody', {}, data.added.map((f) => h('tr', {}, h('th', {}, f.name), h('td', {}, link(f.website)), h('td', {}, link(f.linkedin, f.linkedin && 'LinkedIn'))))))] : h('p', { class: 'empty' }, 'Firms you mark as new appear here.')];
  }
  const save = (item, body, done) => say(() => post('investor', { name: item.name, ...body }), done);
  const find = (item) => {
    const box = h('div'), input = h('input', { value: item.name, 'aria-label': 'Firm name' });
    let close;
    const look = () => act(async () => { const found = await get('firms', { q: input.value }); put(box, found.length ? h('ul', { class: 'todo' }, found.map((f) => h('li', {}, h('div', {}, h('b', {}, f.name), h('div', { class: 'soft' }, link(f.website))), h('button', { class: 'plain', onClick: () => { close(); save(item, { answer: 'firm', firmId: f.id }, `${item.name} is ${f.name}`); } }, 'This one')))) : h('p', { class: 'soft', style: 'margin-top:1rem' }, 'No firm with this name.')); });
    input.addEventListener('input', look);
    dialog(`Which firm is ${item.name}?`, [input, box], (shut) => { close = shut; return [h('button', { class: 'plain', onClick: shut }, 'Cancel')]; });
    look();
  };
  return [...head, data.names.length ? data.names.map((item) => h('div', { class: 'box' }, h('h3', {}, item.maybe.length ? `Is ${item.name} the same as ${item.maybe[0]}?` : `${item.name} is not in your list`),
    h('p', {}, item.raises.slice(0, 3).map((r) => h('div', {}, h('a', { href: `#raises/one/${r.id}` }, r.name), `, ${r.role.toLowerCase()}. `, r.sentence && `“${r.sentence}” `, link(r.url, 'Source')))), (item.website || item.linkedin) && h('p', {}, link(item.website), '  ', link(item.linkedin, item.linkedin && 'LinkedIn')),
    h('div', { class: 'actions' }, item.maybe.map((name) => h('button', { onClick: () => act(async () => { const [firm] = (await get('firms', { q: name })).filter((f) => f.name === name); if (!firm) return find(item); return save(item, { answer: 'firm', firmId: firm.id }, `${item.name} is ${firm.name}`); }) }, `Yes, ${name}`)), h('button', { class: item.maybe.length ? 'plain' : '', onClick: () => save(item, { answer: 'new', website: item.website, linkedin: item.linkedin }, `${item.name} added as a new firm`) }, 'New firm'), h('button', { class: 'plain', onClick: () => find(item) }, 'Find in my list'), h('button', { class: 'plain', onClick: () => save(item, { answer: 'person' }, 'Noted: a person') }, 'A person'), h('button', { class: 'plain', onClick: () => save(item, { answer: 'no' }, `${item.name} removed from its raises`) }, 'Not an investor')))) : h('p', { class: 'empty' }, 'No new names to check.')];
}

// ---------- Market ----------
let slice = {};
async function market() {
  const o = await options(), box = h('div');
  const pick = (name, label, items) => { const select = h('select', {}, h('option', { value: '' }, 'All'), items.map((i) => h('option', { value: i }, i))); select.value = slice[name] ?? ''; select.addEventListener('change', () => { slice[name] = select.value; fill(); }); return h('label', {}, label, select); };
  const day = (name, label) => { const input = h('input', { type: 'date', value: slice[name] ?? '' }); input.addEventListener('change', () => { slice[name] = input.value; fill(); }); return h('label', {}, label, input); };
  const fill = () => act(async () => {
    box.style.opacity = '.5';
    const d = await get('market', slice), wide = new Set(o.wide), sectors = d.sectors.filter((s) => !wide.has(s.name) && s.name !== slice.sector).slice(0, 12), row = (r) => ({ name: r.name, count: r.count, extra: [percent(r.share), r.withAmount >= 5 ? short(r.median) : ''] });
    box.style.opacity = '';
    if (!d.count) return put(box, h('p', { class: 'empty' }, 'No raises match. Choose a wider market.'));
    return put(box,
      h('dl', { class: 'facts' }, [['Raises', d.count.toLocaleString('en-US'), `${d.companies.toLocaleString('en-US')} companies`], ['Middle size', short(d.median), 'half larger, half smaller'], ['Total', short(d.usd), `${d.withAmount.toLocaleString('en-US')} raises stated an amount`]].map(([label, value, note]) => h('div', {}, h('dt', {}, label), h('dd', {}, value, h('small', {}, note))))),
      d.months.length > 1 && [h('h2', {}, 'Raises per month'), columns(d.months, (m) => `${monthName(m.name, true)}: ${plural(m.count, 'raise')}, ${short(m.usd)}`), h('p', { class: 'soft' }, `Your records end on ${date(d.last)}.${d.gaps.length ? ` Not collected: ${d.gaps.length > 12 ? plural(d.gaps.length, 'day') : dayNames(d.gaps)}.` : ''}`)],
      h('h2', {}, 'What changed'), d.changes.length ? [h('p', { class: 'soft' }, `Before and after ${date(d.middle)}. Only changes too large to be chance.`), h('ul', { class: 'why' }, d.changes.map((c) => h('li', {}, h('strong', {}, c.name), ` ${c.shareNow > c.shareThen ? 'rose' : 'fell'} from ${percent(c.shareThen)} to ${percent(c.shareNow)} of raises (${c.before} to ${c.now})`)))] : h('p', {}, d.count < 200 ? 'Too few raises to tell a change from chance.' : 'Nothing moved more than chance explains.'),
      h('div', { class: 'grid' }, h('section', {}, h('h2', {}, 'Sectors'), bars('Sector', sectors.map(row), ['Share', 'Middle size'])), h('section', {}, h('h2', {}, 'Rounds'), bars('Round', d.stages.map(row), ['Share', 'Middle size'])), h('section', {}, h('h2', {}, 'Countries'), bars('Country', d.countries.slice(0, 10).map(row), ['Share', 'Middle size'])), h('section', {}, h('h2', {}, 'Cities'), bars('City', d.cities.map((c) => ({ ...row(c), name: c.name.replace(/United States$/, 'US').replace(/United Kingdom$/, 'UK') })), ['Share', 'Middle size']))),
      h('h2', {}, 'Most active investors'), h('div', { class: 'scroll' }, h('table', {}, h('thead', {}, h('tr', {}, h('th', {}, 'Investor'), h('th', { class: 'num' }, 'Raises'), h('th', { class: 'num' }, 'Last 90 days'), h('th', { class: 'num wide' }, '90 days before'), h('th', { class: 'wide' }, 'Mostly in'), h('th', { class: 'wide' }, 'Last raise'))), h('tbody', {}, d.investors.map((i) => h('tr', {}, h('th', { scope: 'row' }, h('a', { href: `#raises/all/${encodeURIComponent(i.name)}` }, i.name)), h('td', { class: 'num' }, i.count), h('td', { class: 'num' }, i.last90), h('td', { class: 'num wide' }, i.previous90), h('td', { class: 'wide' }, i.sectors.slice(0, 2).join(', ')), h('td', { class: 'wide' }, date(i.last))))))),
      h('div', { class: 'grid' }, d.waking.length > 0 && h('section', {}, h('h2', {}, 'Busier than before'), h('p', { class: 'soft' }, 'At least twice as many raises in the last 90 days as in the 90 before.'), h('ul', { class: 'why' }, d.waking.map((i) => h('li', {}, h('strong', {}, i.name), ` from ${i.previous90} to ${i.last90}`)))), d.pairs.length > 0 && h('section', {}, h('h2', {}, 'Invest together'), h('p', { class: 'soft' }, 'Companies both firms backed in this period.'), h('ul', { class: 'why' }, d.pairs.map((p) => h('li', {}, `${p.a} and ${p.b}: ${p.count}`)))), d.repeats.length > 0 && h('section', {}, h('h2', {}, 'Raised again quickly'), h('ul', { class: 'why' }, d.repeats.map((c) => h('li', {}, h('strong', {}, c.name), `: ${c.rounds.map((r) => [r.round, r.amount].filter(Boolean).join(' ') || 'raise').join(', then ')}, ${c.days} days apart`)))), h('section', {}, h('h2', {}, 'Largest raises'), h('ul', { class: 'why' }, d.biggest.map((r) => h('li', {}, h('a', { href: `#raises/one/${r.id}` }, r.name), ` ${money(r)}, ${date(r.date)}`))))));
  });
  await fill();
  return [...title('Market', 'What your raises say about a market. Amounts are in US dollars at the rate around each date.', h('button', { onClick: () => act(async () => { const saved = await post('saveMarket', slice); notice(`Saved in ${saved.folder}`); await openFile(saved.files[0]); }) }, 'Save as a report')),
    h('div', { class: 'filters' }, pick('sector', 'Sector', o.sectors), pick('region', 'Region or country', [...o.regions, ...o.countries.filter((c) => !o.regions.includes(c))]), pick('stage', 'Round', o.stages), day('from', 'From'), day('to', 'To')), box];
}

// ---------- Clients and briefs ----------
const MARKET = (o) => [['sectors', 'Sectors', 'tags', o.sectors, 'Leave empty for any'], ['places', 'Places', 'tags', [...o.regions, ...o.countries], 'Country, state or city'], ['stages', 'Rounds', 'tags', o.stages], ['minUsd', 'Smallest raise in USD', 'number'], ['maxUsd', 'Largest raise in USD', 'number'], ['keywords', 'Must mention', 'tags', [], 'Any one of these words'], ['exclude', 'Leave out if it mentions', 'tags', []]];
const STATUS = [['trial', 'Free sample'], ['active', 'Paying'], ['paused', 'Paused'], ['ended', 'Ended']], GETS = [['companies', 'Companies that just raised'], ['investors', 'Investors active now (for founders)'], ['both', 'Both']];
async function editRecord(kind, heading, fields, values) {
  const inputs = form(fields, values);
  dialog(heading, inputs.node, (close) => [h('button', { onClick: () => act(async () => { await post('record', { kind, id: values.id, values: inputs.read() }); close(); notice('Saved'); await again(); }) }, 'Save'), h('button', { class: 'plain', onClick: close }, 'Cancel'), values.id && h('button', { class: 'text', onClick: () => act(async () => { const gone = await post('remove', { kind, id: values.id }); close(); await again(); notice('Removed', { undo: async () => { await post('restore', { kind, item: gone }); await again(); } }); }) }, 'Remove')]);
}
const clientFields = (o) => [['company', 'Company'], ['name', 'Contact person'], ['email', 'Email', 'email'], ['gets', 'What they get', 'select', GETS], ['every', 'How often', 'select', [['week', 'Every week'], ['month', 'Every month']]], ['status', 'Status', 'select', STATUS], ...MARKET(o), ['price', 'Price', 'text', [], 'Your words, for example $49 a month'], ['paidUntil', 'Paid until', 'date'], ['nextBrief', 'Next brief', 'date'], ['notes', 'Notes', 'long']];

async function clients(view = '', id = '', kind = 'companies') {
  if (view === 'brief') return briefPage(id, kind);
  const o = await options(), data = await get('clients'), edit = (c = { status: 'trial', gets: 'companies', every: 'week', nextBrief: home.today }) => editRecord('clients', c.id ? `Edit ${c.company || c.name}` : 'New client', clientFields(o), c);
  return [...title('Clients', 'Each client has a market. The brief is written from it; you look it over and send it.', h('button', { onClick: () => edit() }, 'Add a client'), h('a', { class: 'button plain', href: '#clients/brief/new' }, 'Make a sample')),
    data.clients.length ? h('div', { class: 'scroll' }, h('table', {}, h('thead', {}, h('tr', {}, ['Client', 'Market', 'Status', 'Next brief', ''].map((t) => h('th', {}, t)))), h('tbody', {}, data.clients.map((c) => h('tr', {}, h('th', { scope: 'row' }, h('button', { class: 'text', onClick: () => edit(c) }, c.company || c.name), c.price && h('div', { class: 'soft' }, c.price)), h('td', {}, [c.sectors?.join(', ') || 'All sectors', c.places?.join(', ')].filter(Boolean).join(' in ')), h('td', {}, STATUS.find(([v]) => v === c.status)?.[1], c.paidUntil && h('div', { class: 'soft' }, `Paid until ${date(c.paidUntil)}`)), h('td', { class: ['trial', 'active'].includes(c.status) && (c.nextBrief || '') <= home.today ? 'bad' : '' }, date(c.nextBrief) || 'Today'), h('td', { class: 'num' }, h('div', { class: 'actions', style: 'justify-content:flex-end' }, (c.gets === 'both' ? ['companies', 'investors'] : [c.gets || 'companies']).map((k) => h('a', { class: 'button plain', href: `#clients/brief/${c.id}/${k}` }, c.gets === 'both' ? (k === 'investors' ? 'Investors' : 'Companies') : 'Open brief'))))))))) : h('p', { class: 'empty' }, 'No clients yet. Make a sample for someone first: choose their market, look it over, and send it for free.'),
    data.briefs.length > 0 && [h('h2', {}, 'Saved briefs'), h('ul', { class: 'todo' }, data.briefs.slice(0, 15).map((b) => h('li', {}, h('div', {}, h('b', {}, b.name), h('div', { class: 'soft' }, `${b.count} ${b.kind}, ${date(b.from)} to ${date(b.to)}`)), h('div', { class: 'actions' }, h('button', { class: 'text', onClick: () => act(() => openFile(b.files[0])) }, 'Web page'), h('button', { class: 'text', onClick: () => act(() => openFile(b.files[1])) }, 'Spreadsheet')))))].flat()];
}

const sample = { company: '', sectors: [], places: [], stages: [], kind: 'companies' };
async function briefPage(id, kind) {
  const o = await options(), known = (await get('clients')).clients.find((c) => c.id === id), box = h('div');
  const inputs = known ? null : form([['company', 'Who is it for?'], ['kind', 'What they get', 'select', GETS.slice(0, 2)], ...MARKET(o)], sample);
  const days = h('select', {}, (kind === 'investors' ? [[90, '90 days'], [180, '180 days'], [365, '1 year']] : [[7, '7 days'], [14, '14 days'], [31, '31 days']]).map(([v, t]) => h('option', { value: v }, t)));
  days.value = kind === 'investors' ? 180 : known?.every === 'month' ? 31 : 7;
  const ask = () => { const values = inputs ? Object.assign(sample, inputs.read()) : {}; return { ...(known ? { client: known.id, kind } : { ...values, kind: values.kind || kind }), days: values.kind === 'investors' && Number(days.value) < 90 ? 180 : days.value }; };
  const fill = () => act(async () => {
    const b = await get('brief', ask()), frame = h('iframe', { sandbox: 'allow-popups allow-popups-to-escape-sandbox', title: 'The brief as the client sees it' });
    frame.srcdoc = b.html.replace('<head>', '<head><base target="_blank">');
    put(box,
      b.gaps.length > 0 && b.kind === 'companies' && h('p', { class: 'question' }, `${plural(b.gaps.length, 'day is', 'days are')} not collected yet: ${dayNames(b.gaps)}. `, h('a', { href: '#run' }, 'Collect them first'), '.'),
      b.waiting > 0 && b.kind === 'companies' && h('p', { class: 'question' }, `${plural(b.waiting, 'raise')} from this period ${b.waiting === 1 ? 'is' : 'are'} waiting for you and not in the brief. `, h('a', { href: '#raises' }, 'Decide first'), '.'),
      h('div', { class: 'actions', style: 'margin:0 0 1rem' },
        h('button', { onClick: () => act(async () => { const doc = new DOMParser().parseFromString(b.html, 'text/html'); await navigator.clipboard.write([new ClipboardItem({ 'text/html': new Blob([doc.body.innerHTML], { type: 'text/html' }), 'text/plain': new Blob([doc.body.textContent.replace(/\n\s*\n+/g, '\n')], { type: 'text/plain' }) })]); notice('Copied. Paste it into a new email.'); }) }, 'Copy for email'),
        h('button', { class: 'plain', onClick: () => act(async () => { const saved = await post('saveBrief', ask()); notice(`Saved in ${saved.folder}`); await openFile(saved.files[1]); }) }, 'Save and download the spreadsheet'),
        known && h('button', { class: 'plain', onClick: () => act(async () => { const c = await post('briefSent', { client: known.id }); notice(`Marked as sent. The next one is due ${date(c.nextBrief)}.`); go('clients'); }) }, 'I have sent it')), frame);
  });
  days.addEventListener('change', fill);
  await fill();
  return [h('p', {}, h('a', { href: '#clients' }, 'Clients')), ...title(known ? `Brief for ${known.company || known.name}` : 'Make a sample', known ? 'Look it over as the client will. Then copy it into an email and attach the spreadsheet.' : 'Choose their market. Only raises you approved are used.'),
    inputs && h('div', {}, inputs.node, h('button', { class: 'plain', onClick: fill, style: 'margin-bottom:1.25rem' }, 'Update')), h('div', { class: 'filters' }, h('label', {}, 'Period', days)), box];
}

// ---------- Leads ----------
const STAGES = [['new', 'To write to'], ['sent', 'Written to'], ['replied', 'Replied'], ['sample', 'Has a sample'], ['client', 'Client'], ['no', 'Not interested']], KIND = [['founder', 'Founder who is raising'], ['recruiter', 'Recruiter'], ['agency', 'Agency or consultant'], ['software', 'Software seller'], ['investor', 'Investor'], ['other', 'Other']];
async function leads(view = '', q = '') {
  const o = await options(), data = await get('leads'), fields = [['name', 'Name'], ['company', 'Company'], ['kind', 'Who they are', 'select', KIND], ['link', 'Profile or website', 'url'], ['email', 'Email', 'email'], ['stage', 'Stage', 'select', STAGES], ['next', 'Next step on', 'date'], ...MARKET(o).slice(0, 3), ['notes', 'Notes', 'long']];
  const edit = (l = { kind: 'founder', stage: 'new' }) => editRecord('leads', l.id ? `Edit ${l.name}` : 'New lead', fields, l), one = data.leads.find((l) => l.id === view);
  if (one) {
    const d = await get('drafts', { lead: one.id }), said = (text) => act(async () => { await navigator.clipboard.writeText(text); notice('Copied. Read it once more, then send it yourself.'); });
    return [h('p', {}, h('a', { href: '#leads' }, 'Leads')), ...title(one.name, [KIND.find(([v]) => v === one.kind)?.[1], one.company, STAGES.find(([v]) => v === one.stage)?.[1]].filter(Boolean).join(', '), one.link && h('a', { class: 'button plain', href: one.link, target: '_blank', rel: 'noopener noreferrer' }, 'Open profile'), h('button', { class: 'plain', onClick: () => edit(one) }, 'Edit')),
      one.notes && h('p', { style: 'white-space:pre-line' }, one.notes), !one.sectors?.length && h('p', { class: 'question' }, 'No market is set, so the drafts are general. ', h('button', { class: 'text', onClick: () => edit(one) }, 'Choose their sectors'), ` to make them specific. ${data.history.note}`),
      d.note && h('p', { class: 'question' }, d.note),
      d.messages.map((m) => { const box = h('textarea', { 'aria-label': m.when }), size = h('span', { class: 'soft' }), measure = () => { size.textContent = `${box.value.length} of 300 characters`; size.classList.toggle('bad', box.value.length > 300); }; box.value = m.body; box.addEventListener('input', measure); measure(); return h('div', { class: 'message' }, h('h3', {}, m.when), box, h('div', { class: 'actions', style: 'margin-top:.5rem' }, h('button', { class: 'plain', onClick: () => said(box.value) }, 'Copy'), size)); }),
      d.proof?.length > 0 && h('p', { class: 'soft' }, 'Check before you send: ', d.proof.map((p, i) => [i > 0 && ', ', link(p.url, p.name)])),
      h('div', { class: 'actions' }, ['new', 'sent'].includes(one.stage) && h('button', { onClick: () => act(async () => { const l = await post('sent', { lead: one.id }); notice(l.next ? `Follow up once, on ${date(l.next)}` : 'Noted. No more follow-ups.'); go('leads'); }) }, one.stage === 'new' ? 'I have sent the first message' : 'I have sent the follow-up'), h('a', { class: 'button plain', href: '#clients/brief/new', onClick: () => Object.assign(sample, { company: one.company || one.name, sectors: one.sectors ?? [], places: one.places ?? [], stages: one.stages ?? [], kind: one.kind === 'founder' ? 'investors' : 'companies' }) }, 'Make their free sample'))];
  }
  const here = STAGES.some(([v]) => v === view) ? view : 'open', find = decodeURIComponent(q).toLowerCase(), due = (l) => l.next && l.next <= home.today && !['client', 'no'].includes(l.stage);
  const wanted = data.leads.filter((l) => (here === 'open' ? !['client', 'no'].includes(l.stage) : l.stage === here) && (!find || `${l.name} ${l.company} ${l.notes}`.toLowerCase().includes(find))).sort((a, b) => Number(due(b)) - Number(due(a)) || (a.next || '9').localeCompare(b.next || '9'));
  const file = h('input', { type: 'file', accept: '.csv,text/csv', hidden: true });
  file.addEventListener('change', () => act(async () => { const got = await post('importLeads', { csv: await file.files[0].text(), kind: 'founder' }); notice(`${plural(got.count, 'person', 'people')} added${got.skipped ? `, ${got.skipped} skipped because they are already here or have no name` : ''}`); await again(); }));
  const r = data.rates;
  return [...title('Leads', `${plural(data.sentToday, 'first message')} sent today. Every message is yours to read, change and send. This tool never sends anything.`, h('button', { onClick: () => edit() }, 'Add a person'), h('button', { class: 'plain', onClick: () => file.click() }, 'Import a CSV file'), file),
    h('p', {}, r.sent >= 10 ? `${r.sent} written to, ${r.replied} replied, ${r.bought} bought.` : data.history.note), tabs('leads', [['open', 'Open', data.leads.filter((l) => !['client', 'no'].includes(l.stage)).length], ...STAGES.map(([v, t]) => [v, t, data.leads.filter((l) => l.stage === v).length])], here),
    wanted.length ? h('div', { class: 'scroll' }, h('table', {}, h('thead', {}, h('tr', {}, ['Name', 'Who', 'Market', 'Stage', 'Next step'].map((t) => h('th', {}, t)))), h('tbody', {}, wanted.slice(0, 200).map((l) => h('tr', {}, h('th', { scope: 'row' }, h('a', { href: `#leads/${l.id}` }, l.name || l.email), l.company && h('div', { class: 'soft' }, l.company)), h('td', {}, KIND.find(([v]) => v === l.kind)?.[1]), h('td', {}, [l.sectors?.join(', '), l.places?.join(', ')].filter(Boolean).join(' in ') || h('span', { class: 'soft' }, 'Not set')), h('td', {}, STAGES.find(([v]) => v === l.stage)?.[1]), h('td', { class: due(l) ? 'bad' : '' }, l.next ? `${due(l) ? 'Due ' : ''}${date(l.next)}` : '')))))) : h('p', { class: 'empty' }, data.leads.length ? 'Nobody here.' : 'Add people who are raising, or who sell to startups. Or import a CSV file with the columns Name, Profile, Company and Status.'), wanted.length > 200 && h('p', { class: 'soft' }, `Showing the first 200 of ${wanted.length.toLocaleString('en-US')}.`)];
}

// ---------- Marketing ----------
const copyButton = (text, label = 'Copy') => h('button', { class: 'plain', onClick: (event) => act(async () => { const button = event.currentTarget; await navigator.clipboard.writeText(typeof text === 'function' ? text() : text); button.textContent = 'Copied'; setTimeout(() => { button.textContent = label; }, 2500); }) }, label);
const draft = (label, text, limit) => { const box = h('textarea', { 'aria-label': label }), size = h('span', { class: 'soft' }), measure = () => { const n = [...box.value.replace(/https?:\/\/\S+/g, 'x'.repeat(23))].length; size.textContent = limit ? `${n} of ${limit} letters` : ''; size.classList.toggle('bad', Boolean(limit) && n > limit); }; box.value = text; box.style.minHeight = `${Math.min(26, text.split('\n').reduce((n, line) => n + Math.max(1, Math.ceil(line.length / 78)), 1) * 1.45 + 1.2)}rem`; box.addEventListener('input', measure); measure(); return h('div', { class: 'message' }, h('h3', {}, label), box, h('div', { class: 'actions', style: 'margin-top:.5rem' }, copyButton(() => box.value), size)); };

async function marketing(view = 'posts', id = '') {
  const d = await get('marketing'), here = ['posts', 'places', 'plan'].includes(view) ? view : 'posts';
  const head = [...title('Marketing', 'Every text is written from your own numbers. Read it, change it, post it yourself. This tool never posts anything.'), tabs('marketing', [['posts', 'Posts for this week', d.posts.length], ['places', 'Launch texts', d.places.length], ['plan', 'The first two weeks']], here)];
  if (here === 'plan') return [...head, d.started ? h('p', { style: 'margin-top:1.25rem' }, `You started on ${date(d.started)}. The steps are on `, h('a', { href: '#today' }, 'your Today page'), '.') : h('div', { style: 'margin-top:1.25rem' }, h('p', {}, 'Start when the website is live. The steps then appear on your Today page with their dates.'), h('button', { onClick: () => act(async () => { const { count } = await post('startPlan'); notice(`${plural(count, 'step')} added to your list`); go('today'); }) }, 'Start the two weeks today')),
    h('ol', { class: 'steps' }, d.plan.map((step) => h('li', {}, h('strong', {}, `Day ${step.day + 1}: ${step.title}`), h('p', { class: 'soft' }, step.notes))))];
  if (here === 'places') return [...head, d.places.map((p) => h('section', {}, h('h2', {}, p.where), p.link && h('p', {}, link(p.link, 'Open the page')), p.texts.map(([label, text]) => draft(label, text))))];
  if (!d.posts.length) return [...head, h('p', { class: 'empty' }, 'Posts appear here when your panel has raises.')];
  const post1 = d.posts.find((p) => p.id === id) ?? d.posts.find((p) => p.day === new Date(`${home.today}T00:00:00Z`).toLocaleDateString('en-US', { weekday: 'long', timeZone: 'UTC' })) ?? d.posts[0];
  return [...head, h('div', { class: 'desk' }, h('ul', { class: 'pick' }, d.posts.map((p) => h('li', {}, h('button', { 'aria-current': p === post1 ? 'true' : undefined, onClick: () => go(`marketing/posts/${p.id}`) }, h('b', {}, p.day), p.title, p.posted && [h('br'), `Posted ${date(p.posted)}`])))),
    h('article', {}, h('h2', { style: 'margin-top:0' }, post1.title), h('p', { class: 'soft' }, post1.check),
      post1.raises?.some((r) => !r.approved) && h('p', { class: 'question' }, 'Not approved by you yet: ', post1.raises.filter((r) => !r.approved).map((r, i) => [i > 0 && ', ', h('a', { href: `#raises/one/${r.id}` }, r.name)]), '. Look at them before you post.'),
      draft('LinkedIn', post1.linkedin), h('div', { class: 'message' }, h('h3', {}, 'First comment on LinkedIn'), h('p', {}, post1.page), copyButton(post1.page, 'Copy the link')), draft('X', post1.x, 280),
      h('div', { class: 'actions' }, h('button', { onClick: () => act(async () => { await post('posted', { id: post1.id }); notice('Noted', { undo: async () => { await post('posted', { id: post1.id, on: false }); await again(); } }); await again(); }) }, 'I have posted it'))))];
}

// ---------- Money ----------
async function cash() {
  const d = await get('money'), p = d.plan, edit = (s = { date: home.today }) => editRecord('sales', s.id ? 'Edit sale' : 'New sale', [['client', 'Client'], ['what', 'What they bought'], ['usd', 'Amount in USD', 'number'], ['date', 'Invoice date', 'date'], ['paidOn', 'Paid on', 'date', [], 'Leave empty until the money arrives'], ['notes', 'Notes', 'long']], s);
  const inputs = form([['goal', 'Target in USD', 'number'], ['by', 'By', 'date'], ['price', 'Price per month in USD', 'number'], ['months', 'Months each buyer pays in this time', 'number', [], '12 if they pay for a year at once'], ['messagesADay', 'Messages a day', 'number', [], 'Up to 25'], ['replyRate', 'Replies, in %', 'number', [], d.own.replyRate !== null ? 'From your own log' : d.history.messages ? `Yours before: ${d.history.replies} of ${d.history.messages}` : 'A guess'], ['buyRate', 'Repliers who buy, in %', 'number', [], d.own.buyRate !== null ? 'From your own log' : 'A guess, until 20 people have replied']], { ...p, replyRate: Math.round(p.replyRate * 1000) / 10, buyRate: Math.round(p.buyRate * 1000) / 10 });
  const x = d.path;
  return [...title('Money', null, h('button', { onClick: () => edit() }, 'Add a sale')),
    h('dl', { class: 'facts' }, [['Received', dollars(d.totals.paid) || '$0', ''], ['Waiting to be paid', dollars(d.totals.waiting) || '$0', ''], ['Still to go', dollars(x.left), `to ${dollars(p.goal)} by ${date(p.by)}`]].map(([l, v, n]) => h('div', {}, h('dt', {}, l), h('dd', {}, v, n && h('small', {}, n))))),
    d.perDay.offers.length > 0 && h('div', { class: 'box' }, h('h2', {}, `What ${dollars(d.perDay.daily)} a day means`), h('p', {}, `It is ${dollars(d.perDay.month)} a month. One of these lines alone brings that:`), h('ul', { class: 'why' }, d.perDay.offers.map((o) => h('li', {}, h('strong', {}, o.name), `: ${o.text}`)))),
    h('div', { class: 'box' }, h('h2', {}, 'What the target needs'), h('p', {}, `At ${p.messagesADay} messages on each of ${x.days} working days, you write to ${x.messages.toLocaleString('en-US')} people. About ${x.replies.toLocaleString('en-US')} reply and ${Math.round(x.buyers).toLocaleString('en-US')} buy. That brings about `, h('strong', {}, dollars(x.brings)), '.'),
      h('p', {}, x.left ? ['To reach the target you need ', h('strong', {}, `${x.buyersNeeded?.toLocaleString('en-US') ?? '?'} buyers`), ` at this price, or ${x.messagesADayNeeded?.toLocaleString('en-US') ?? '?'} messages a day at these rates.`, x.messagesADayNeeded > 25 && ' That is more than one person can write well. A higher price, yearly payment or partners who bring many buyers close the gap; more messages do not.'] : 'You have reached the target.'), d.past && h('p', { class: 'soft' }, d.past),
      h('details', {}, h('summary', {}, 'Change the numbers'), inputs.node, h('button', { onClick: () => act(async () => { const v = inputs.read(); await post('plan', { ...v, replyRate: v.replyRate / 100, buyRate: v.buyRate / 100 }); await again(); }) }, 'Calculate'))),
    x.left > 0 && d.offers.length > 0 && [h('h2', {}, 'What each offer alone would need'), h('p', { class: 'soft' }, `To bring the ${dollars(x.left)} still missing by ${date(p.by)}. Suggested prices; none has been tested yet.`), h('div', { class: 'scroll' }, h('table', { style: 'max-width:52rem' }, h('thead', {}, h('tr', {}, h('th', {}, 'Offer'), h('th', { class: 'wide' }, 'For'), h('th', { class: 'num' }, 'Price'), h('th', { class: 'num' }, 'Buyers needed'))), h('tbody', {}, d.offers.map((o) => h('tr', {}, h('th', { scope: 'row' }, o.name), h('td', { class: 'wide' }, o.who), h('td', { class: 'num' }, `${dollars(o.price)}${o.monthly ? ' a month' : ''}`), h('td', { class: 'num' }, o.buyers.toLocaleString('en-US')))))))],
    d.sales.length ? [h('h2', {}, 'Sales'), h('table', {}, h('thead', {}, h('tr', {}, h('th', {}, 'Client'), h('th', {}, 'What'), h('th', { class: 'num' }, 'Amount'), h('th', {}, 'Invoice'), h('th', {}, 'Paid'))), h('tbody', {}, d.sales.map((s) => h('tr', {}, h('th', { scope: 'row' }, h('button', { class: 'text', onClick: () => edit(s) }, s.client || 'No name')), h('td', {}, s.what), h('td', { class: 'num' }, dollars(s.usd)), h('td', {}, date(s.date)), h('td', { class: s.paidOn ? 'good' : '' }, s.paidOn ? date(s.paidOn) : 'Not yet')))))] : h('p', { class: 'soft' }, 'Log each sale here to see how far you are.')].flat();
}

// ---------- Accuracy ----------
async function accuracyScreen() {
  const { facts, accuracy: a } = await get('checks'), rows = Object.entries(a.columns).sort((x, y) => y[1].total - x[1].total);
  const answer = (fact, value) => act(async () => { await post('check', { ...fact, answer: value }); await again(); });
  const [fact] = facts;
  if (fact) onKeys({ y: () => answer(fact, 'right'), n: () => answer(fact, 'wrong'), l: () => answer(fact, 'unclear') });
  return [...title('Accuracy', 'Open the source and compare. Your answers give the only accuracy figure worth showing a client: one a person measured.'),
    h('p', {}, h('strong', {}, a.note)),
    fact ? h('div', { class: 'box' }, h('h2', {}, `${fact.company}: is the ${fact.label.toLowerCase()} ${fact.value.length < 80 ? `“${fact.value}”` : 'below'} right?`), fact.value.length >= 80 && h('p', {}, fact.value), h('p', {}, h('span', { class: 'soft' }, 'The tool read: '), fact.text || 'no sentence saved'), h('p', {}, link(fact.url, 'Open the source')), h('div', { class: 'actions' }, h('button', { onClick: () => answer(fact, 'right') }, 'Right', h('kbd', {}, 'Y')), h('button', { class: 'plain', onClick: () => answer(fact, 'wrong') }, 'Wrong', h('kbd', {}, 'N')), h('button', { class: 'plain', onClick: () => answer(fact, 'unclear') }, 'Cannot tell', h('kbd', {}, 'L')))) : h('p', { class: 'empty' }, 'Approve some raises first. Random facts from them appear here.'),
    rows.length > 0 && [h('h2', {}, 'By column'), h('table', { style: 'max-width:32rem' }, h('thead', {}, h('tr', {}, h('th', {}, 'Column'), h('th', { class: 'num' }, 'Right'), h('th', { class: 'num' }, 'Checked'))), h('tbody', {}, rows.map(([name, c]) => h('tr', {}, h('th', { scope: 'row' }, name.replaceAll('_', ' ')), h('td', { class: 'num' }, c.right), h('td', { class: 'num' }, c.total)))))]].flat();
}

// ---------- Run ----------
const earlierRuns = (runs) => runs.length > 0 && [h('h2', {}, 'Earlier runs'), h('table', { style: 'max-width:46rem' }, h('thead', {}, h('tr', {}, h('th', {}, 'Days'), h('th', { class: 'num' }, 'New'), h('th', { class: 'num' }, 'Matched to your sheet'), h('th', { class: 'num' }, 'Problems'))), h('tbody', {}, runs.map((x) => h('tr', {}, h('th', { scope: 'row' }, x.from === x.to ? date(x.to) : `${date(x.from)} to ${date(x.to)}`, x.missed?.length > 0 && h('div', { class: 'soft' }, `${dayNames(x.missed)} not complete yet`)), h('td', { class: 'num' }, x.added ?? 0), h('td', { class: 'num' }, x.matched ?? 0), h('td', { class: 'num' }, x.problems?.length ?? 0)))))];
const sourcesOf = (last) => last?.sources?.length > 0 && [h('h2', {}, 'Sources in the last run'), h('div', { class: 'scroll' }, h('table', {}, h('thead', {}, h('tr', {}, h('th', {}, 'Source'), h('th', { class: 'num' }, 'Articles'), h('th', { class: 'num' }, 'Read'), h('th', { class: 'num' }, 'Raises'), h('th', {}, 'Problem'))), h('tbody', {}, last.sources.map((x) => h('tr', {}, h('th', { scope: 'row' }, x.source), h('td', { class: 'num' }, x.listed), h('td', { class: 'num' }, x.read), h('td', { class: 'num' }, x.deals), h('td', { class: x.problem ? 'bad' : 'soft' }, ({ 'HTTP 403': 'The site refused GitHub (403)' })[x.problem] || x.problem || 'None'))))))];

/** In Claude: GitHub collects every night, and the results are brought here. */
async function runOnline(d, s) {
  const inputs = form([['name', 'Your name'], ['site', 'Your website', 'url'], ['address', 'Postal address', 'text', [], 'Printed in briefs. Needed for sales emails to the US'], ['priceText', 'Price used in messages', 'text', [], 'For example $49 a month'], ['messagesADay', 'First messages a day', 'number', [], 'At most 25']], s), courier = extras.courier();
  return [...title('Run', 'GitHub reads new filings and announcements every night at about 9:47 am in India. It is a plain program: it does not use Claude, and nothing runs on your computer.',
    h('a', { class: 'button', href: `${extras.repo}/actions/workflows/filedfirst.yml`, target: '_blank', rel: 'noopener noreferrer' }, 'Run it now on GitHub'), h('button', { class: 'plain', onClick: () => act(async () => { await post('run'); const got = (await get('run')).change; await again(); notice(got?.added ? `${plural(got.added, 'new raise')} came in` : 'Nothing new was brought here yet'); }) }, 'Look for new raises'), h('button', { class: 'plain', onClick: extras.openResult }, 'Open a result file')),
    d.lines.length > 0 && h('div', { class: 'log' }, d.lines.join('\n')),
    courier ? h('p', {}, `Claude brings the results here. It last looked on ${new Date(courier.at).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}. `, courier.problem && h('strong', {}, courier.problem))
      : h('p', {}, 'To bring a result here yourself, open ', link(`${extras.repo}/tree/main/store/panel`, 'the results on GitHub'), ', download the newest file, then choose "Open a result file". The files are locked, and only this panel can read them.'),
    h('details', {}, h('summary', {}, 'How to run it yourself'), h('ol', {},
      h('li', {}, 'Choose "Run it now on GitHub", signed in to GitHub as the owner of the website.'),
      h('li', {}, 'Choose "Run workflow", then the green "Run workflow" button. The first run took 43 minutes. The website updates by itself.'),
      h('li', {}, 'When it has a green tick, open ', link(`${extras.repo}/tree/main/store/panel`, 'the results on GitHub'), ' and download the newest file.'),
      h('li', {}, 'Come back here and choose "Open a result file". Or wait: Claude brings it here once a day.'))),
    h('h2', {}, 'Your data'), h('p', {}, 'It is kept in your Claude account, so it is the same on every device. Only you can open it. ', extras.savedCopy() ? `You last saved a copy on ${date(extras.savedCopy())}.` : 'You have not saved a copy yet.'),
    h('div', { class: 'actions' }, h('button', { class: 'plain', onClick: () => act(async () => { await extras.saveCopy(); await again(); notice('The copy is in your downloads. Keep it private.'); }) }, 'Save a copy'), h('button', { class: 'plain', onClick: extras.openCopy }, 'Open a copy'), h('button', { class: 'text', onClick: extras.erase }, 'Delete everything')),
    h('h2', {}, 'Settings'), inputs.node, h('button', { class: 'plain', onClick: () => act(async () => { await post('settings', inputs.read()); notice('Saved'); await again(); }) }, 'Save settings'),
    sourcesOf(d.runs[0]), earlierRuns(d.runs)].flat();
}

let watching;
async function run() {
  clearTimeout(watching);
  const [d, s] = await Promise.all([get('run'), get('settings')]);
  if (d.online) return runOnline(d, s);
  const days = h('input', { type: 'number', min: 1, max: 90, value: d.days, style: 'width:6rem' }), log = h('div', { class: 'log' }, d.lines.join('\n'));
  const inputs = form([['name', 'Your name'], ['email', 'Your email', 'email', [], 'Sent only to the SEC, which asks who runs the tool'], ['site', 'Your website', 'url'], ['address', 'Postal address', 'text', [], 'Printed in briefs. Needed for sales emails to the US'], ['priceText', 'Price used in messages', 'text', [], 'For example $49 a month'], ['messagesADay', 'First messages a day', 'number', [], 'At most 25'], ['autoRun', 'Collect once a day', 'check', [], 'While this panel is open'], ['autoRunAt', 'At', 'time', [], 'The SEC publishes its list at about 10 pm in New York']], s);
  const watch = () => { watching = setTimeout(async () => { if (location.hash !== '#run') return; const now = await get('run').catch(() => null); if (!now) return; if (!now.running) { if (now.change) notice(`Finished: ${plural(now.change.added, 'new raise')}, ${now.change.matched} matched to your sheet`); await show({ keepPlace: true }); return; } const low = log.scrollTop + log.clientHeight >= log.scrollHeight - 30; log.textContent = now.lines.join('\n'); if (low) log.scrollTop = log.scrollHeight; watch(); }, 1500); };
  if (d.running) watch();
  queueMicrotask(() => { log.scrollTop = log.scrollHeight; });
  return [...title('Run', 'Reads new SEC filings, announcements, company websites and job boards. Free sources only.'),
    d.running ? [h('p', {}, h('strong', {}, 'Collecting now.'), ' You can keep working in the panel.'), log, h('button', { class: 'plain', onClick: () => act(async () => { await post('stop'); await again(); }) }, 'Stop')]
      : [h('div', { class: 'filters' }, h('label', { style: 'flex:none' }, 'Days to check', days), h('button', { onClick: () => act(async () => { await post('run', { days: days.value }); await show(); }) }, 'Collect new raises')), h('p', { class: 'soft' }, 'A day takes a few minutes. The first run goes back further and can take an hour or more, because each site is read slowly and politely. You can keep working.'), !d.configured && h('p', { class: 'question' }, 'Fill in your name and email below first.'), d.lines.length > 0 && h('details', { open: d.code !== 0 }, h('summary', {}, d.code === 0 ? 'Messages of the last run' : 'The last run reported a problem'), log)],
    h('h2', {}, 'Settings'), inputs.node, h('button', { class: 'plain', onClick: () => act(async () => { await post('settings', inputs.read()); notice('Saved'); await again(); }) }, 'Save settings'), h('p', { class: 'soft', style: 'margin-top:1rem' }, `Your private data is in ${s.folder}. A copy is kept there for each of the last 14 days you worked. Never upload this folder.`),
    sourcesOf(d.runs[0]), earlierRuns(d.runs)].flat();
}

export const SCREENS = { today, raises, investors, market, clients, leads, marketing, money: cash, accuracy: accuracyScreen, run };

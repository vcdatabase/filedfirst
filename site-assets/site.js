// Menu, search, filters, sorting, the round size checker and copy buttons. The pages work without it.
{
  const { root, tail } = document.currentScript.dataset, $ = (id) => document.getElementById(id), all = (query, from = document) => [...from.querySelectorAll(query)];
  const el = (tag, props = {}, ...kids) => { const node = Object.assign(document.createElement(tag), props); node.append(...kids); return node; };
  const link = (path) => (/^https:/.test(path) ? path : `${root}${path}/${tail}`), plain = (text) => text.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

  // Menu on small screens
  const top = document.querySelector('.top'), menu = top.querySelector('.menu');
  menu.addEventListener('click', () => { const open = top.classList.toggle('open'); menu.setAttribute('aria-expanded', open); menu.textContent = open ? 'Close' : 'Menu'; });

  // Search. The list of names is loaded when someone first uses it, and nothing that is typed leaves the browser.
  let names;
  const load = () => (names ??= fetch(`${root}search.json`).then((r) => r.json()).then((rows) => rows.map(([name, kind, path, note, more]) => ({ name, kind, path, note, title: plain(name), text: plain(`${name} ${kind} ${more}`) }))));
  const find = (rows, query) => {
    const words = plain(query).split(/[^\p{L}\p{N}/&.+-]+/u).filter(Boolean);
    if (!words.length) return [];
    const fits = (r) => words.filter((w) => r.text.includes(w)).length, most = Math.max(...rows.map(fits)); // every word, or as many as possible
    return rows.filter((r) => most && fits(r) === most).map((r) => ({ r, score: (r.title === words.join(' ') ? 8 : 0) + (r.title.startsWith(words[0]) ? 4 : 0) + (words.every((w) => r.title.includes(w)) ? 2 : 0) + (r.kind === 'Announced' ? 0 : 1) })).sort((a, b) => b.score - a.score).map((x) => x.r);
  };
  const results = (rows) => el('ul', { className: 'hits' }, ...rows.map((r) => el('li', {}, el('a', { href: link(r.path) }, el('b', { textContent: r.name }), el('span', { textContent: r.kind }), el('span', { textContent: r.note })))));
  // Both boxes, in the header and on the home page, work the same way.
  for (const box of [$('find'), $('hero-find')].filter(Boolean)) {
  const form = box.form;
  let shown = null, turn = 0;
  const close = () => { shown?.remove(); shown = null; };
  box.addEventListener('focus', load);
  box.addEventListener('input', async () => {
    const mine = ++turn, rows = await load().catch(() => []);
    if (mine !== turn) return;
    close();
    if (box.value.trim()) form.append(shown = find(rows, box.value).length ? results(find(rows, box.value).slice(0, 7)) : el('ul', { className: 'hits' }, el('li', { className: 'note', textContent: 'Nothing found. Try a shorter word.' })));
  });
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const first = find(await load().catch(() => []), box.value)[0];
    try { sessionStorage.setItem('search', box.value); } catch { /* the search page then starts empty */ }
    location.href = first && find(await load(), box.value).length === 1 ? link(first.path) : link('search');
  });
  form.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') { close(); box.focus(); return; }
    if (!shown || !['ArrowDown', 'ArrowUp'].includes(event.key)) return;
    event.preventDefault();
    const stops = [box, ...all('a', shown)];
    stops[(stops.indexOf(document.activeElement) + (event.key === 'ArrowDown' ? 1 : -1) + stops.length) % stops.length].focus();
  });
  document.addEventListener('click', (event) => { if (!form.contains(event.target)) close(); });
  }
  document.addEventListener('keydown', (event) => { if (event.key === '/' && !event.ctrlKey && !event.metaKey && !event.target.closest('input,select,textarea')) { event.preventDefault(); ($('hero-find') ?? $('find')).focus(); } });

  // What you saved and when you were last here stay in this browser.
  const memory = (() => { try { return JSON.parse(localStorage.getItem('filedfirst') ?? '{}'); } catch { return {}; } })(), saved = new Set(memory.saved ?? []);
  const today = new Date().toISOString().slice(0, 10), before = memory.today === today ? memory.before : memory.today;
  const keep = () => { try { localStorage.setItem('filedfirst', JSON.stringify({ saved: [...saved].slice(-500), today, before })); } catch { /* works for this visit only */ } };
  keep();
  if (before) for (const row of all('tr[data-date]')) if (row.dataset.date > before) row.querySelector('th a')?.after(el('b', { className: 'fresh', textContent: 'New' }));
  for (const button of all('[data-star]')) {
    const draw = () => button.setAttribute('aria-pressed', saved.has(button.dataset.star));
    button.hidden = false; draw();
    button.addEventListener('click', () => { const id = button.dataset.star; if (!saved.delete(id)) saved.add(id); keep(); draw(); $('filters')?.dispatchEvent(new Event('input')); });
  }

  const search = $('search');
  if (search) {
    const show = async () => {
      const rows = await load().catch(() => null), hits = rows && find(rows, search.value);
      $('found').replaceChildren(!rows ? el('p', { textContent: 'The search list could not be loaded. Reload the page to try again.' }) : !search.value.trim() ? el('p', { className: 'note', textContent: 'Try "robotics", "Berlin" or "series a".' }) : hits.length ? results(hits.slice(0, 60)) : el('p', { textContent: `Nothing found for "${search.value}". Try a shorter word, or a market such as "fintech".` }));
    };
    let start = new URLSearchParams(location.search).get('q') ?? '';
    try { start ||= sessionStorage.getItem('search') ?? ''; sessionStorage.removeItem('search'); } catch { /* starts empty */ }
    search.value = start; search.addEventListener('input', show); show(); search.focus();
  }

  // Filters, sorting and totals over the list of raises
  const filters = $('filters'), table = $('raises'), cash = (v) => { const [size, unit] = v >= 999.5e6 ? [1e9, 'B'] : v >= 999500 ? [1e6, 'M'] : [1e3, 'K'], n = v / size; return `$${n >= 100 || size < 1e6 ? Math.round(n) : +n.toFixed(1)}${unit}`; };
  if (filters && table) {
    const body = table.tBodies[0], rows = [...body.rows].map((row) => ({ row, text: plain(`${row.textContent} ${row.dataset.words ?? ''}`), name: row.querySelector('th a').textContent, ...row.dataset, markets: (row.dataset.markets ?? '').split('|').filter(Boolean), raised: Number(row.dataset.raised) }));
    const boxes = ['q', 'market', 'region', 'min', 'told', 'sort'].map($), starts = boxes.map((b) => b.value), given = new URLSearchParams(location.search), first = Number(table.dataset.limit) || 100, step = first < 100 ? 20 : 100;
    boxes.forEach((b, i) => { b.value = given.get(b.id) ?? starts[i]; if (b.selectedIndex === -1) b.value = starts[i]; });
    const by = { date: (a, b) => b.date.localeCompare(a.date) || b.raised - a.raised, raised: (a, b) => b.raised - a.raised, name: (a, b) => a.name.localeCompare(b.name), place: (a, b) => a.place.localeCompare(b.place) || b.raised - a.raised };
    let limit = first, turned = false;
    const heads = all('thead th[data-by]', table);
    const show = () => {
      const words = plain($('q').value).trim().split(/\s+/), market = $('market').value, sort = $('sort').value;
      const hits = rows.filter((r) => words.every((w) => r.text.includes(w)) && (!market || (market === '-' ? !r.markets.length : r.markets.includes(market))) && (!$('region').value || r.region === $('region').value) && (!$('told').value || r.told === $('told').value) && (!$('mine').checked || saved.has(r.id)) && r.raised >= Number($('min').value));
      hits.sort(by[sort]); if (turned) hits.reverse();
      body.replaceChildren(...hits.slice(0, limit).map((r) => r.row));
      const sizes = hits.map((r) => r.raised).filter(Boolean).sort((a, b) => a - b), total = sizes.reduce((a, b) => a + b, 0), half = sizes.length / 2, middle = sizes.length % 2 ? sizes[Math.floor(half)] : (sizes[half - 1] + sizes[half]) / 2;
      $('count').replaceChildren(el('b', { textContent: hits.length === rows.length ? `${rows.length} raises` : `${hits.length} of ${rows.length} raises` }), sizes.length > 1 ? `, ${cash(total)} in total, middle raise ${cash(middle)}` : '');
      const view = new URLSearchParams(boxes.filter((b, i) => b.value !== starts[i]).map((b) => [b.id, b.value])).toString();
      if ($('share')) history.replaceState(null, '', view ? `?${view}` : location.pathname);
      $('clear').hidden = !view && !$('mine').checked;
      const extra = ['region', 'min', 'told'].filter((id) => $(id).value !== starts[boxes.indexOf($(id))]).length + ($('mine').checked ? 1 : 0); $('more-ways').textContent = extra ? `More filters (${extra})` : 'More filters';
      for (const chip of all('.chip', filters)) chip.setAttribute('aria-pressed', $(chip.dataset.set).value === chip.dataset.to);
      for (const th of heads) if (th.dataset.by === sort) th.setAttribute('aria-sort', (sort === 'name' || sort === 'place') !== turned ? 'ascending' : 'descending'); else th.removeAttribute('aria-sort');
      table.parentElement.hidden = !hits.length; $('none').hidden = hits.length > 0;
      $('more').hidden = hits.length <= limit; $('more').textContent = `Show ${Math.min(step, hits.length - limit)} more`;
    };
    for (const th of heads) { const kids = [...th.childNodes], label = el('button', { type: 'button', textContent: kids[0].textContent }); kids[0].replaceWith(label); label.addEventListener('click', () => { turned = $('sort').value === th.dataset.by && !turned; $('sort').value = th.dataset.by; show(); }); }
    $('more-ways').addEventListener('click', () => { const open = $('ways').hidden; $('ways').hidden = !open; $('more-ways').setAttribute('aria-expanded', open); });
    filters.hidden = false;
    filters.addEventListener('input', (event) => { limit = first; if (event.target === $('sort')) turned = false; show(); });
    filters.addEventListener('submit', (event) => event.preventDefault());
    filters.addEventListener('click', (event) => { const chip = event.target.closest('.chip'); if (!chip) return; const box = $(chip.dataset.set); box.value = box.value === chip.dataset.to ? starts[boxes.indexOf(box)] : chip.dataset.to; limit = first; turned = false; show(); });
    $('clear').addEventListener('click', () => { boxes.forEach((b, i) => { b.value = starts[i]; }); $('mine').checked = turned = false; show(); $('q').focus(); });
    $('share')?.addEventListener('click', async () => { try { await navigator.clipboard.writeText(location.href); $('share').textContent = 'Link copied'; } catch { $('share').textContent = 'Copy it from the address bar'; } setTimeout(() => { $('share').textContent = 'Copy link to this view'; }, 2500); });
    $('more').addEventListener('click', () => { limit += step; show(); });
    show();
  }

  // Quick look: the filing, or the investor's newest deals, in one row
  const quick = (row, button) => {
    const x = JSON.parse(row.dataset.quick), own = row.querySelector('th a');
    const cell = el('td', { colSpan: row.cells.length }, el('div', {}, el('p', { textContent: x.about }), el('dl', {}, ...[['Invests at', x.stages.length > 2 ? `${x.stages[0]} to ${x.stages.at(-1)}` : x.stages.join(', ')], ['Offices', x.offices]].filter(([, v]) => v).map(([label, value]) => el('div', {}, el('dt', { textContent: label }), el('dd', { textContent: value })))), el('p', {}, 'Newest deals: ', ...x.deals.flatMap(([name, amount, url], i) => [i ? ', ' : '', el('a', { href: url, textContent: name }), amount && ` (${amount})`])), el('p', { className: 'links' }, el('a', { className: 'button', href: own.href, textContent: 'Full page' }))));
    row.after(el('tr', { className: 'look' }, cell)); button.setAttribute('aria-expanded', true);
  };
  const look = (row) => {
    const button = row.querySelector('.open'), below = row.nextElementSibling;
    if (below?.classList.contains('look')) { below.remove(); button.setAttribute('aria-expanded', false); return; }
    if (row.dataset.quick) { quick(row, button); return; }
    const x = JSON.parse(row.dataset.look), raised = Number(row.dataset.raised), part = x.wanted > raised ? raised / x.wanted : 1, fact = (label, value) => value && el('div', {}, el('dt', { textContent: label }), el('dd', { textContent: value }));
    const bar = el('div', { className: 'part' }, Object.assign(el('i'), { style: `width:${Math.max(1, part * 100)}%` }));
    const links = [el('a', { className: 'button', href: row.querySelector('th a').href, textContent: 'Full page' }), el('a', { href: x.filing, textContent: 'SEC filing' }), x.site && el('a', { href: x.site, rel: 'noopener nofollow', textContent: 'Website' })].filter(Boolean);
    const cell = el('td', { colSpan: row.cells.length }, el('div', {}, el('p', {}, el('b', { textContent: cash(raised) }), x.wanted > raised ? ` raised of the ${cash(x.wanted)} it wants (${Math.round(part * 100)}%)` : x.wanted ? ' raised, the full amount it wanted' : ' raised so far'), ...(x.wanted ? [bar] : []), el('dl', {}, ...[fact('First money in', x.first), fact('Filed', x.filed), fact('Market or industry', x.industry)].filter(Boolean)), el('p', { className: 'links' }, ...links)));
    row.after(el('tr', { className: 'look' }, cell)); button.setAttribute('aria-expanded', true);
  };
  for (const button of all('.open')) button.hidden = false;
  document.addEventListener('click', (event) => {
    const row = event.target.closest('.raises tbody tr:not(.look)');
    if (!row || event.target.closest('a,.star,[data-tip]') || String(getSelection())) return;
    if (row.dataset.look || row.dataset.quick) look(row); else if (row.querySelector('th a')) location.href = row.querySelector('th a').href;
  });

  // The list of investors
  const firms = $('firms'), ask = $('firm-filters');
  if (firms && ask) {
    const body = firms.tBodies[0], rows = [...body.rows].map((row) => ({ row, text: plain(row.textContent), name: row.cells[0].firstChild.textContent, markets: row.dataset.markets.split('|'), turn: row.dataset.turn, last: row.dataset.last, count: +row.dataset.count, last90: +row.dataset.last90, pace: +row.dataset.pace })), heads = all('th[data-by]', firms);
    let limit = 25, by = 'count', turned = false;
    const show = () => {
      const words = plain($('firm-q').value).trim().split(/\s+/), market = $('firm-market').value, turn = $('firm-turn').value;
      const hits = rows.filter((r) => words.every((w) => r.text.includes(w)) && (!market || r.markets.includes(market)) && (!turn || r.turn === turn)).sort((a, b) => (by === 'name' ? a.name.localeCompare(b.name) : by === 'last' ? b.last.localeCompare(a.last) : b[by] - a[by]) || b.count - a.count);
      if (turned) hits.reverse();
      body.replaceChildren(...hits.slice(0, limit).map((r) => r.row));
      $('firm-count').replaceChildren(el('b', { textContent: hits.length === rows.length ? `${rows.length} investors` : `${hits.length} of ${rows.length} investors` }));
      firms.parentElement.hidden = !hits.length; $('firm-none').hidden = hits.length > 0; $('firm-more').hidden = hits.length <= limit; $('firm-more').textContent = `Show ${Math.min(25, hits.length - limit)} more`;
      for (const th of heads) if (th.dataset.by === by) th.setAttribute('aria-sort', (by === 'name') !== turned ? 'ascending' : 'descending'); else th.removeAttribute('aria-sort');
    };
    for (const th of heads) { const label = el('button', { type: 'button', textContent: th.textContent }); th.replaceChildren(label); label.addEventListener('click', () => { turned = by === th.dataset.by && !turned; by = th.dataset.by; show(); }); }
    ask.hidden = false; ask.addEventListener('input', () => { limit = 25; show(); }); ask.addEventListener('submit', (event) => event.preventDefault());
    $('firm-more').addEventListener('click', () => { limit += 25; show(); });
    show();
  }

  // A box that narrows one table
  const within = $('within');
  within?.addEventListener('input', () => { const rows = all('tbody tr', $(within.dataset.table)), words = plain(within.value).trim().split(/\s+/); let left = 0; for (const row of rows) left += !(row.hidden = !words.every((w) => plain(row.textContent).includes(w))); $('within-count').textContent = within.value.trim() ? `${left} of ${rows.length}` : ''; });

  // Tables that sort when a heading is pressed
  for (const sortable of all('table.sort')) all('thead th', sortable).forEach((th, i) => {
    const button = el('button', { type: 'button', textContent: th.textContent }), value = (row) => row.cells[i].dataset.v ?? row.cells[i].textContent;
    th.replaceChildren(button);
    button.addEventListener('click', () => {
      const down = i ? th.getAttribute('aria-sort') !== 'descending' : th.getAttribute('aria-sort') === 'ascending';
      for (const other of all('thead th', sortable)) other.removeAttribute('aria-sort');
      th.setAttribute('aria-sort', down ? 'descending' : 'ascending');
      sortable.tBodies[0].append(...[...sortable.tBodies[0].rows].sort((a, b) => (i ? value(a) - value(b) : value(a).localeCompare(value(b))) * (down ? -1 : 1)));
    });
  });

  // Round size checker
  const checker = $('checker');
  if (checker) {
    const sizes = JSON.parse($('sizes-data').textContent), market = $('c-market'), round = $('c-round'), amount = $('c-amount'), money = (v) => (v >= 999.5e6 ? `$${+(v / 1e9).toFixed(1)}B` : v >= 999500 ? `$${v >= 1e8 ? Math.round(v / 1e6) : +(v / 1e6).toFixed(1)}M` : `$${Math.round(v / 1e3)}K`);
    const read = (text) => { const m = /^\$?\s*([\d.,]+)\s*(k|thousand|m|mn|million|b|bn|billion)?$/i.exec(text.trim()); if (!m) return null; const n = Number(m[1].replace(/,/g, '')), unit = (m[2] ?? '')[0]?.toLowerCase(); return n ? n * (unit === 'k' || unit === 't' ? 1e3 : unit === 'm' ? 1e6 : unit === 'b' ? 1e9 : n < 1000 ? 1e6 : 1) : null; };
    const draw = () => {
      const [name, rounds] = sizes[market.selectedIndex], before = round.value;
      round.replaceChildren(...rounds.map(([text]) => el('option', { textContent: text, selected: text === before })));
      if (!rounds.some(([text]) => text === before)) round.value = (rounds.find(([text]) => text === 'Seed') ?? rounds[0])[0];
      const [, count, low, middle, high] = rounds.find(([text]) => text === round.value), mine = read(amount.value), where = name === 'All markets' ? 'across all markets' : `in ${name}`;
      const verdict = mine === null ? '' : mine > high ? 'Yours is bigger than three quarters of them.' : mine < low ? 'Yours is smaller than three quarters of them.' : `Yours is typical, in the ${mine >= middle ? 'upper' : 'lower'} half.`;
      const from = Math.log(Math.min(low, mine ?? low) / 1.6), to = Math.log(Math.max(high, mine ?? high) * 1.6), at = (v) => `${((Math.log(v) - from) / (to - from)) * 100}%`, near = (Math.log(high) - Math.log(low)) / (to - from) < 0.34;
      const bar = el('div', { className: 'scale' }, Object.assign(el('i'), { style: 'left:0;right:0' }), Object.assign(el('i', { className: 'half' }), { style: `left:${at(low)};right:calc(100% - ${at(high)})` }), ...(near ? [[Math.sqrt(low * high), `${money(low)} to ${money(high)}`]] : [[low, money(low)], [middle, `${money(middle)} middle`], [high, money(high)]]).map(([v, text]) => Object.assign(el('b', { textContent: text }), { style: `left:${at(v)}` })), ...(mine === null ? [] : [Object.assign(el('em', { textContent: `You: ${money(mine)}` }), { style: `left:${at(mine)}` })]));
      bar.setAttribute('role', 'img'); bar.setAttribute('aria-label', `Half are between ${money(low)} and ${money(high)}${mine === null ? '' : `. Yours is ${money(mine)}`}`);
      $('answer').replaceChildren(el('p', {}, el('b', { textContent: `The middle ${round.value} round ${where} was ${money(middle)}.` }), ` Half were between ${money(low)} and ${money(high)}. ${verdict}`), bar, el('p', { className: 'note', textContent: `From ${count} rounds with a stated amount.${amount.value.trim() && mine === null ? ' Write the amount like 4M, 750K or 4,000,000.' : ''}` }));
    };
    checker.addEventListener('input', draw); checker.addEventListener('submit', (event) => event.preventDefault()); draw();
  }

  // Details of a mark: point at it, tap it, or reach its link with the keyboard
  const note = el('div', { id: 'tip' }, el('b'), el('span')); note.setAttribute('role', 'status'); document.body.append(note);
  let marked = null;
  const hide = () => { marked?.classList.remove('on'); marked = null; note.classList.remove('on'); };
  const tell = (mark) => {
    if (mark === marked) return;
    hide(); if (!mark) return;
    marked = mark; mark.classList.add('on');
    note.firstChild.textContent = mark.dataset.tip; note.lastChild.textContent = mark.dataset.more;
    const m = mark.getBoundingClientRect(), n = note.getBoundingClientRect(), y = m.top - n.height - 10 < 8 ? m.bottom + 10 : m.top - n.height - 10;
    note.style.transform = `translate(${Math.round(Math.min(innerWidth - n.width - 8, Math.max(8, m.left + m.width / 2 - n.width / 2)))}px,${Math.round(y)}px)`;
    note.classList.add('on');
  };
  document.addEventListener('pointerover', (event) => { if (event.pointerType === 'mouse') tell(event.target.closest('[data-tip]')); });
  document.addEventListener('click', (event) => { const mark = event.target.closest('[data-tip]'); if (!event.target.closest('a')) tell(mark); });
  document.addEventListener('focusin', (event) => { const mark = event.target.matches(':focus-visible') && event.target.closest('[data-tip]'); if (mark) setTimeout(() => { if (document.activeElement === event.target) tell(mark); }, 80); }); // after the page has scrolled to it
  document.addEventListener('focusout', hide); document.addEventListener('keydown', (event) => { if (event.key === 'Escape') hide(); });
  addEventListener('scroll', hide, { passive: true });

  // Charts draw themselves once, when they come into view
  if ('IntersectionObserver' in window && !matchMedia('(prefers-reduced-motion:reduce)').matches) {
    const count = (node) => { const text = node.textContent, goal = Number(text.replace(/,/g, '')); if (!goal) return; const from = performance.now(), step = (now) => { const t = Math.min(1, (now - from) / 700); node.textContent = t < 1 ? Math.round(goal * (1 - (1 - t) ** 3)).toLocaleString('en-US') : text; if (t < 1) requestAnimationFrame(step); }; requestAnimationFrame(step); };
    const watch = new IntersectionObserver((seen) => { for (const { target, isIntersecting } of seen) if (isIntersecting) { watch.unobserve(target); target.classList.remove('wait'); if (target.matches('dd')) count(target); else { target.classList.add('run'); setTimeout(() => target.classList.remove('run'), 1800); } } }, { threshold: 0.15 });
    const charts = new Set([...all('.bars,.ranges,.columns,.path').map((x) => x.parentElement), ...all('.raises:not(.told) tbody tr').slice(0, 40)]);
    for (const chart of charts) { chart.classList.add('wait'); watch.observe(chart); }
    for (const number of all('.strip dd')) watch.observe(number);
  }

  // Copy buttons
  for (const button of all('[data-copy]')) button.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(button.dataset.copy); button.textContent = 'Copied'; } catch { button.textContent = 'Select the text to copy it'; }
    setTimeout(() => { button.textContent = 'Copy'; }, 2500);
  });

  // On the private test link there is nowhere to send an address to.
  if (tail) for (const signup of all('.signup form')) signup.addEventListener('submit', (event) => { event.preventDefault(); signup.querySelector('p').textContent = 'This is the test version, so nothing was sent. Sign-up works on the public site.'; });
}

// Shared tools for every screen: building the page, talking to the server, and moving between screens.
import { SCREENS } from './screens.js';

/** h('p', { class: 'soft' }, 'text', node, [more]). Text is always added as text, never as HTML. */
export function h(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value === undefined || value === null || value === false) continue;
    if (key.startsWith('on')) node.addEventListener(key.slice(2).toLowerCase(), value);
    else if (key in node && !['list', 'form', 'type'].includes(key) && typeof value !== 'string') node[key] = value;
    else node.setAttribute(key === 'className' ? 'class' : key, value === true ? '' : value);
  }
  node.append(...parts(children));
  return node;
}
const parts = (children) => children.flat(Infinity).filter((child) => child !== null && child !== undefined && child !== false && child !== true).map((child) => (child instanceof Node ? child : document.createTextNode(String(child))));
/** Replaces what is inside a node. */
export const put = (node, ...children) => node.replaceChildren(...parts(children));

/** On your computer, the panel asks its own small server. In Claude, online.js answers inside the page. */
let answer = async (path, query, body) => {
  const text = new URLSearchParams(Object.entries(query).filter(([, v]) => v !== undefined && v !== '' && v !== null)).toString();
  let response;
  try {
    response = await fetch(`/api/${path}${text && `?${text}`}`, { headers: { 'X-Panel': '1', ...(body && { 'Content-Type': 'application/json' }) }, ...(body && { method: 'POST', body: JSON.stringify(body) }) });
  } catch {
    throw new Error('The panel is not running any more. Start it again with "npm run admin".');
  }
  const data = await response.json();
  if (!response.ok) throw new Error(data.error);
  return data;
};
export const useAnswers = (work) => { answer = work; };
export const get = (path, query = {}) => answer(path, query);
export const post = (path, body = {}) => answer(path, {}, body);
/** Opens a finished brief or report. */
let files = (name) => { if (name.endsWith('.html')) window.open(`/api/file/${name}`, '_blank', 'noopener'); else location.href = `/api/file/${name}`; };
export const useFiles = (work) => { files = work; };
export const openFile = (name) => files(name);
/** What only the online panel has: saving and opening a copy of your data. */
export const extras = {};

let timer;
export function notice(text, { undo, failed } = {}) {
  const box = document.getElementById('notice'), close = () => box.replaceChildren();
  clearTimeout(timer);
  box.replaceChildren(h('div', { class: failed ? 'failed' : '' }, text, undo && h('button', { class: 'text', onClick: () => { close(); act(undo); } }, 'Undo')));
  timer = setTimeout(close, undo || failed ? 8000 : 4000);
}
/** Runs something the user asked for, and says so if it fails. */
export async function act(work) {
  try { return await work(); } catch (error) { notice(error.message, { failed: true }); return undefined; }
}

// ---------- Words ----------
export const date = (day) => (day ? new Date(`${String(day).slice(0, 10)}T00:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }) : '');
/** "Dec 25, Dec 26 and Dec 30" */
export const days = (list) => { const names = list.map((d) => date(d).replace(/, \d{4}$/, '')); return names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`; };
export const plural = (n, one, many = `${one}s`) => `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`;
export const dollars = (n) => (n === null || n === undefined || n === '' ? '' : `$${Math.round(n).toLocaleString('en-US')}`);
export const short = (value) => { if (value === null || value === undefined) return ''; for (const [size, letter] of [[1e9, 'B'], [1e6, 'M'], [1e3, 'K']]) if (value / size >= 0.9995) { const n = value / size; return `$${n >= 100 ? Math.round(n) : Math.round(n * 10) / 10}${letter}`; } return `$${Math.round(value)}`; };
export const percent = (share) => `${share >= 0.0995 ? Math.round(share * 100) : Math.round(share * 1000) / 10}%`;
export const link = (url, text) => (/^https?:\/\//i.test(url ?? '') ? h('a', { href: url, target: '_blank', rel: 'noopener noreferrer' }, text ?? url.replace(/^https?:\/\/(www\.)?|\/$/g, '')) : text ?? '');

// ---------- Forms ----------
/** fields: [name, label, kind, options, hint]. Kinds: text, long, number, date, select, tags, check. */
export function form(fields, values = {}) {
  const inputs = {};
  const node = h('div', { class: 'fields' }, fields.map(([name, label, kind = 'text', options = [], hint]) => {
    const value = values[name] ?? '', id = `f-${name}`;
    if (kind === 'tags') return (inputs[name] = tags(name, label, options, value, hint)).node;
    if (kind === 'check') { const box = h('input', { type: 'checkbox', id, checked: Boolean(value) }); inputs[name] = { read: () => box.checked }; return h('label', { class: 'all', style: 'display:flex;gap:.6rem;align-items:center' }, box, h('span', {}, label, hint && h('small', {}, hint))); }
    const input = kind === 'long' ? h('textarea', { id }) : kind === 'select' ? h('select', { id }, options.map((o) => { const [v, t] = Array.isArray(o) ? o : [o, o]; return h('option', { value: v }, t); })) : h('input', { id, type: kind, step: kind === 'number' ? 'any' : undefined, min: kind === 'number' ? 0 : undefined });
    input.value = value;
    inputs[name] = { read: () => input.value };
    return h('label', { class: kind === 'long' ? 'all' : '' }, label, hint && h('small', {}, hint), input);
  }));
  return { node, read: () => Object.fromEntries(Object.entries(inputs).map(([name, input]) => [name, input.read()])) };
}

/** Type or choose, press Enter, and it becomes a chip. Click a chip to remove it. */
function tags(name, label, options, value, hint) {
  const chosen = [...(Array.isArray(value) ? value : String(value).split(',').map((v) => v.trim()).filter(Boolean))], chips = h('div', { class: 'chips' }), listId = `list-${name}`;
  const input = h('input', { id: `f-${name}`, list: listId, placeholder: options.length ? 'Any. Type or choose' : 'None. Type and press Enter', autocomplete: 'off' });
  const draw = () => chips.replaceChildren(...chosen.map((item, i) => h('button', { type: 'button', class: 'chip', 'aria-label': `Remove ${item}`, onClick: () => { chosen.splice(i, 1); draw(); input.focus(); } }, item, h('span', { 'aria-hidden': 'true' }, '×'))));
  const add = () => { for (const item of input.value.split(',').map((v) => v.trim()).filter(Boolean)) { const known = options.find((o) => o.toLowerCase() === item.toLowerCase()) ?? item; if (!chosen.includes(known)) chosen.push(known); } input.value = ''; draw(); };
  input.addEventListener('keydown', (event) => { if (event.key === 'Enter' || event.key === ',') { event.preventDefault(); add(); } });
  input.addEventListener('change', add);
  draw();
  return { node: h('label', {}, label, hint && h('small', {}, hint), input, h('datalist', { id: listId }, options.map((o) => h('option', { value: o }))), chips), read: () => { add(); return chosen; } };
}

export function dialog(title, content, buttons) {
  const box = h('dialog', { 'aria-label': title }, h('h2', {}, title), content, h('div', { class: 'actions' }, buttons((value) => { box.close(); return value; })));
  box.addEventListener('close', () => box.remove());
  document.body.append(box);
  box.showModal();
  return box;
}

// ---------- Moving around ----------
const NAV = [['today', 'Today'], ['raises', 'Raises'], ['investors', 'Investors'], ['market', 'Market'], ['clients', 'Clients'], ['leads', 'Leads'], ['marketing', 'Marketing'], ['money', 'Money'], ['accuracy', 'Accuracy'], ['run', 'Run']];
const COUNTS = { raises: ['approve', 'decide', 'copy'], investors: ['seats', 'investors'], clients: ['briefs', 'renew'], leads: ['follow'], money: ['unpaid'], accuracy: ['accuracy'], run: ['sources'] };
export let home = null;
export async function refreshCounts() {
  home = await get('home');
  const here = location.hash.slice(1).split('/')[0] || 'today';
  document.querySelector('nav').replaceChildren(...NAV.map(([id, title]) => {
    const count = home.jobs.filter((job) => COUNTS[id]?.includes(job.id)).reduce((sum, job) => sum + job.count, 0);
    return h('a', { href: `#${id}`, 'aria-current': id === here ? 'page' : undefined }, title, count > 0 && h('b', { 'aria-label': `${count} waiting` }, count));
  }));
  return home;
}

let keys = {}, turn = 0;
/** Keys that work on the current screen, for example { y: approve }. */
export const onKeys = (map) => { keys = map; };
document.addEventListener('keydown', (event) => {
  if (event.ctrlKey || event.metaKey || event.altKey || event.repeat || event.target.closest('input,textarea,select,dialog')) return;
  const work = keys[event.key.toLowerCase()];
  if (work) { event.preventDefault(); work(); }
});

export const go = (hash) => { if (location.hash === `#${hash}`) show(); else location.hash = hash; };
export async function show({ keepPlace = false } = {}) {
  const mine = ++turn, [name, ...rest] = (location.hash.slice(1) || 'today').split('/').map(decodeURIComponent), main = document.getElementById('main'), place = scrollY;
  try {
    await refreshCounts();
    const pressed = keys;
    keys = {};
    const content = await (SCREENS[name] ?? SCREENS.today)(...rest);
    if (mine !== turn) { keys = pressed; return; } // a newer screen was opened meanwhile
    put(main, content);
    document.title = `${main.querySelector('h1')?.textContent ?? 'Panel'} – FiledFirst panel`;
    scrollTo(0, keepPlace ? place : 0);
  } catch (error) {
    if (mine === turn) main.replaceChildren(h('h1', {}, 'This could not be opened'), h('p', { class: 'sub' }, error.message), h('button', { onClick: () => show() }, 'Try again'));
  }
}
addEventListener('hashchange', () => {
  if (!home || !document.querySelector('nav').children.length) return; // the panel is not open yet, or not any more
  document.querySelectorAll('dialog').forEach((d) => d.close()); show().then(() => document.getElementById('main').focus({ preventScroll: true })); });

if (document.documentElement.dataset.panel === 'online') import('./online.js').then(({ begin }) => begin()).catch((error) => put(document.getElementById('main'), h('h1', {}, 'The panel could not be opened'), h('p', { class: 'sub' }, error.message)));
else show();

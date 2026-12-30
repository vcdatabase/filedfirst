// Two simple charts: columns over time, and bars in a table. One colour, because there is one series.
import { h } from './app.js';
const NS = 'http://www.w3.org/2000/svg';
const draw = (tag, attributes, text) => { const node = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attributes)) node.setAttribute(k, v); if (text !== undefined) node.textContent = text; return node; };
export const monthName = (key, long) => new Date(`${key}-01T00:00:00Z`).toLocaleDateString('en-US', { month: long ? 'long' : 'short', ...(long && { year: 'numeric' }), timeZone: 'UTC' });

/** items: [{ name: '2026-01', count }]. label(item) is what the tooltip says. */
export function columns(items, label) {
  const W = 720, tall = 150, base = 176, most = Math.max(...items.map((i) => i.count), 1), slot = W / items.length, width = Math.min(24, slot * 0.6), tip = h('div', { class: 'tip', hidden: true });
  const svg = draw('svg', { viewBox: `0 0 ${W} 200`, role: 'group', 'aria-label': 'Raises per month' });
  svg.append(draw('line', { x1: 0, x2: W, y1: base, y2: base, stroke: '#d1d5db' }));
  const box = h('div', { class: 'chart' }, tip);
  items.forEach((item, i) => {
    const height = Math.max(2, (item.count / most) * tall), x = i * slot + (slot - width) / 2, y = base - height, group = draw('g', { tabindex: 0, role: 'img', 'aria-label': label(item) });
    group.append(draw('rect', { class: 'hit', x: i * slot + 1, y: 0, width: slot - 2, height: 199, fill: 'transparent' }), draw('path', { class: 'mark', d: `M${x},${base}V${y + 4}a4,4 0 0 1 4,-4h${width - 8}a4,4 0 0 1 4,4V${base}z` }), draw('text', { x: x + width / 2, y: y - 7, 'text-anchor': 'middle' }, item.count.toLocaleString('en-US')), draw('text', { x: x + width / 2, y: 195, 'text-anchor': 'middle' }, monthName(item.name)));
    const show = () => { tip.textContent = label(item); tip.hidden = false; tip.style.left = `${((x + width / 2) / W) * 100}%`; tip.style.top = `${((y - 20) / 200) * 100}%`; }, hide = () => { tip.hidden = true; };
    for (const [event, act] of [['pointerenter', show], ['focus', show], ['pointerleave', hide], ['blur', hide]]) group.addEventListener(event, act);
    svg.append(group);
  });
  box.prepend(svg);
  return box;
}

/** rows: [{ name, count, extra: [text] }] */
export function bars(head, rows, extraHeads = []) {
  const most = Math.max(...rows.map((r) => r.count), 1);
  return h('table', { class: 'bars' }, h('thead', {}, h('tr', {}, h('th', {}, head), h('th', {}), h('th', { class: 'num' }, 'Raises'), extraHeads.map((t) => h('th', { class: 'num wide' }, t)))),
    h('tbody', {}, rows.map((r) => { const bar = h('i'); bar.style.width = `${(100 * r.count) / most}%`; return h('tr', {}, h('th', { scope: 'row' }, r.name), h('td', { class: 'bar' }, bar), h('td', { class: 'num' }, r.count.toLocaleString('en-US')), (r.extra ?? []).map((t) => h('td', { class: 'num wide' }, t))); })));
}

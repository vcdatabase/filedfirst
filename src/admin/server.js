// Run: npm run admin
// The panel on your own computer. It listens on 127.0.0.1, so nobody else on your network or the internet can open it.
import { execFile, spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openDb, privateFolder } from '../db.js';
import { Problem, RUN_AT, createApi, localToday } from './api.js';

const HOME = resolve(fileURLToPath(new URL('../..', import.meta.url)));
const TYPES = { html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8', woff2: 'font/woff2', png: 'image/png' };
// The same addresses as on the website, so both versions use the same page.
const FILES = Object.fromEntries([['/', 'src/admin/ui/index.html'], ...['app.js', 'screens.js', 'charts.js', 'style.css'].map((name) => [`/src/admin/ui/${name}`, `src/admin/ui/${name}`]), ['/src/website/names.js', 'src/website/names.js'], ['/archivo.woff2', 'site-assets/archivo.woff2'], ['/favicon.svg', 'site-assets/favicon.svg']]);

export function createPanel({ folder, port, home = HOME, today = localToday, log = console.log }) {
  const db = openDb(folder), out = join(folder, 'briefs');
  const run = { child: null, lines: [], startedAt: '', endedAt: '', code: null, change: null };
  const configured = () => Boolean(db.settings.contact) || existsSync(join(home, 'config.json'));

  function start(days) {
    if (run.child) throw new Problem('It is already running');
    if (!configured()) throw new Problem('Fill in your name and email under Run first. The SEC asks every automated tool who runs it.');
    Object.assign(run, { lines: [], startedAt: new Date().toISOString(), endedAt: '', code: null, change: null });
    const child = spawn(process.execPath, [join(home, 'src', 'scrape.js'), String(days)], { cwd: home, env: { ...process.env, PRIVATE_DIR: folder, ...(db.settings.contact && { SEC_CONTACT: db.settings.contact }) } });
    run.child = child;
    const add = (part) => { run.lines.push(...String(part).split(/\r?\n/).filter(Boolean)); run.lines.splice(0, Math.max(0, run.lines.length - 400)); };
    child.stdout.on('data', add);
    child.stderr.on('data', add);
    child.on('error', (error) => add(`Could not start: ${error.message}`));
    child.on('close', (code) => {
      run.child = null;
      Object.assign(run, { endedAt: new Date().toISOString(), code });
      try { run.change = collectInbox(); } catch (error) { add(`The results could not be taken in: ${error.message}`); }
    });
  }

  const { GET, POST, take, daysToCollect } = createApi({
    db, today,
    runner: { online: false, configured, start, stop: () => run.child?.kill(), state: () => ({ running: Boolean(run.child), lines: run.lines, startedAt: run.startedAt, endedAt: run.endedAt, code: run.code, change: run.change }) },
    files: { place: folder, save: (name, content) => { mkdirSync(out, { recursive: true }); writeFileSync(join(out, name), content); } },
  });

  function collectInbox() {
    let change = null;
    for (const box of db.inbox()) {
      const got = take(box.read());
      change = change ? { added: change.added + got.added, updated: change.updated + got.updated, matched: change.matched + got.matched } : got;
      box.done();
    }
    return change;
  }
  collectInbox();

  /** While the panel is open, it can collect once a day by itself. */
  function onTheHour() {
    if (!db.settings.autoRun || run.child || !configured()) return;
    const now = new Date(), clock = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    if (clock >= (db.settings.autoRunAt || RUN_AT) && db.settings.lastAutoRun !== today()) {
      db.settings.lastAutoRun = today();
      db.save('settings');
      try { start(daysToCollect()); } catch (error) { log(error.message); }
    }
  }

  // ---------- The web server ----------
  const origins = new Set([`http://127.0.0.1:${port}`, `http://localhost:${port}`]);
  const HEADERS = { 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', 'Cache-Control': 'no-store', 'X-Frame-Options': 'SAMEORIGIN', 'Content-Security-Policy': "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self'; connect-src 'self'; frame-src 'self' blob:; base-uri 'none'; form-action 'none'; frame-ancestors 'self'" };

  async function answer(request, response) {
    const send = (status, body, type = 'application/json; charset=utf-8', extra = {}) => { response.writeHead(status, { ...HEADERS, 'Content-Type': type, ...extra }); response.end(type.startsWith('application/json') ? JSON.stringify(body) : body); };
    // Another website open in the same browser must not be able to read or change anything here.
    if (!origins.has(`http://${request.headers.host}`)) return send(403, { error: 'Open the panel at the address shown in the terminal' });
    const url = new URL(request.url, `http://${request.headers.host}`), name = url.pathname.slice(5);
    if (request.method === 'GET' && Object.hasOwn(FILES, url.pathname)) return send(200, readFileSync(join(HOME, FILES[url.pathname])), TYPES[FILES[url.pathname].split('.').at(-1)]);
    if (!url.pathname.startsWith('/api/')) return send(404, { error: 'Not found' });
    if (request.method === 'GET' && name.startsWith('file/')) {
      const file = decodeURIComponent(name.slice(5));
      if (!/^[\w-]+\.(?:html|xlsx)$/.test(file) || !existsSync(join(out, file))) return send(404, { error: 'This file was not found' });
      return file.endsWith('.xlsx') ? send(200, readFileSync(join(out, file)), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', { 'Content-Disposition': `attachment; filename="${file}"` })
        : send(200, readFileSync(join(out, file)), 'text/html; charset=utf-8', { 'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; img-src data:" });
    }
    if (request.headers['x-panel'] !== '1' || (request.headers.origin && !origins.has(request.headers.origin))) return send(403, { error: 'This request did not come from the panel' });
    if (request.method === 'GET') return Object.hasOwn(GET, name) ? send(200, GET[name](Object.fromEntries(url.searchParams))) : send(404, { error: 'Not found' });
    if (request.method !== 'POST' || !Object.hasOwn(POST, name)) return send(404, { error: 'Not found' });
    let size = 0;
    const parts = [];
    for await (const part of request) { if ((size += part.length) > 3_000_000) throw new Problem('This is too large', 413); parts.push(part); }
    let body;
    try { body = JSON.parse(Buffer.concat(parts).toString() || '{}'); } catch { throw new Problem('This could not be read'); }
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw new Problem('This could not be read');
    return send(200, (await POST[name](body)) ?? { ok: true });
  }

  const server = createServer((request, response) => {
    answer(request, response).catch((error) => {
      if (!(error instanceof Problem)) log(error);
      if (!response.headersSent) response.writeHead(error.status ?? 500, { ...HEADERS, 'Content-Type': 'application/json; charset=utf-8' });
      response.end(JSON.stringify({ error: error instanceof Problem ? error.message : 'Something went wrong. The details are in the terminal window.' }));
    });
  });
  const clock = setInterval(onTheHour, 60_000);
  clock.unref();
  server.on('close', () => { clearInterval(clock); run.child?.kill(); });
  return { server, db };
}

function openBrowser(url) {
  const [command, args] = { win32: ['cmd', ['/c', 'start', '', url]], darwin: ['open', [url]] }[process.platform] ?? ['xdg-open', [url]];
  execFile(command, args, () => { /* the address is in the terminal too */ });
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT ?? 4178), folder = privateFolder(HOME), url = `http://127.0.0.1:${port}`;
  if (!existsSync(folder)) mkdirSync(folder, { recursive: true });
  const { server, db } = createPanel({ folder, port });
  server.on('error', (error) => { console.error(error.code === 'EADDRINUSE' ? `The panel is already open at ${url}. Close the other terminal window first, or just use that address.` : error.message); process.exit(1); });
  server.listen(port, '127.0.0.1', () => {
    console.log(`\nYour panel: ${url}\nYour data:  ${folder} (${db.raises.length.toLocaleString('en-US')} raises, ${db.firms.length.toLocaleString('en-US')} investors)\n\nKeep this window open while you use it. Press Ctrl+C to stop.`);
    if (!process.env.NO_BROWSER) openBrowser(url);
  });
}

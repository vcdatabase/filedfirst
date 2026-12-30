// The panel as a private page in the owner's Claude account. The work is the same as on a computer (api.js); only the place where
// the data is kept is different (cloud.js). Nothing you type or decide is sent anywhere else.
import { unlock, unzipped } from '../../lock.js';
import { Problem, createApi, localToday } from '../api.js';
import { REPO, readdress } from '../links.js';
import { act, dialog, extras, h, notice, plural, put, show, useAnswers, useFiles } from './app.js';
import { openCloud } from './cloud.js';

export const EMPTY = { raises: [], firms: [], names: {}, people: [], clients: [], leads: [], sales: [], checks: [], todos: [], runs: [], briefs: [], settings: {} };
const KIND = 'filedfirst-private', main = document.getElementById('main'), PARTS = Object.keys(EMPTY);
const full = (data) => Object.fromEntries(PARTS.map((name) => [name, data?.[name] ?? structuredClone(EMPTY[name])]));

async function readText(file) {
  const raw = new Uint8Array(await file.arrayBuffer());
  return raw[0] === 0x1f && raw[1] === 0x8b ? unzipped(raw) : new TextDecoder().decode(raw);
}
/** A copy you saved: { kind, made, data }. */
async function readCopy(file) {
  let copy;
  try { copy = JSON.parse(await readText(file)); } catch { /* explained below */ }
  if (![KIND, 'new-raises-private'].includes(copy?.kind) || !Array.isArray(copy.data?.raises)) throw new Error('This is not a copy of your panel. Its name starts with "filedfirst-copy".');
  return copy;
}
const pick = (accept, work) => { const input = h('input', { type: 'file', accept }); input.addEventListener('change', () => input.files[0] && work(input.files[0])); input.click(); };

/** Shows in the menu whether everything is saved. */
function status(text, retry) {
  const box = document.getElementById('saved');
  put(box, text, retry && [' ', h('button', { class: 'text', onClick: retry }, 'Try again')]);
  box.classList.toggle('bad', Boolean(retry));
}
const stopHere = (title, text, button, work) => { document.querySelector('nav').replaceChildren(); status(''); put(main, h('h1', {}, title), h('p', { class: 'sub' }, text), button && h('button', { onClick: work }, button)); };

export async function begin() {
  const slow = setTimeout(() => put(main, h('p', {}, 'Still waiting for your data. If this stays, check that you are signed in to Claude and reload the page.')), 10_000);
  const [store, downloads] = await Promise.all([globalThis.claude?.use?.('db') ?? null, globalThis.claude?.use?.('downloads') ?? null]);
  if (!store) { clearTimeout(slow); return stopHere('Open this page in Claude', 'Your data is kept in your Claude account. Sign in to Claude with the account that made this page, then open it again.'); }
  const cloud = openCloud(store, crypto.randomUUID());
  const saveAs = async (filename, data) => {
    if (!downloads) throw new Error('This app cannot save files. Open the page in a browser on your computer.');
    try { await downloads.save({ filename, data }); } catch (error) { if (error?.code === 'declined') throw new Error('The file was not saved.'); throw new Error(`The file could not be saved (${error?.message ?? error}).`); }
  };

  await cloud.claim();
  const loaded = await cloud.load();
  clearTimeout(slow);
  if (!loaded) {
    const open = (file) => act(async () => { const copy = await readCopy(file); notice('Saving your data...'); await cloud.save(PARTS, full(copy.data)); location.reload(); });
    return stopHere('Your panel is empty', 'Open a copy that you saved before. It is kept in your Claude account, and only you can see it.', 'Choose the file', () => pick('.gz,.json,application/json,application/gzip', open));
  }

  // Every change is shown at once and saved a moment later.
  let last = 0, saving = null;
  const waiting = new Set(), db = { ...full(loaded), newId: (prefix) => `${prefix}${(last = Math.max(Date.now(), last + 1)).toString(36)}` };
  async function work() {
    try {
      while (waiting.size) {
        const names = [...waiting];
        waiting.clear();
        try { await cloud.save(names, db); } catch (error) { names.forEach((name) => waiting.add(name)); throw error; }
      }
      status('Everything is saved');
    } catch (error) {
      if (error.elsewhere) return taken();
      status(error.message, () => { status('Saving...'); flush(); });
    }
  }
  const flush = () => (saving ??= new Promise((done) => { setTimeout(done, 150); }).then(work).finally(() => { saving = null; }));
  db.save = (...names) => { names.forEach((name) => waiting.add(name)); status('Saving...'); flush(); };
  const settled = async () => { await flush(); if (waiting.size) throw new Error('The last change could not be saved. Check your internet connection.'); };
  let gone = false;
  function taken() { if (gone) return; gone = true; leave(); stopHere('The panel is open somewhere else', 'It was opened in another tab or on another device. Only one can be open, so that your changes never overwrite each other.', 'Use it here', () => location.reload()); }
  const leave = cloud.watch(taken);
  addEventListener('beforeunload', (event) => { if (waiting.size && !gone) event.preventDefault(); });

  const state = { running: false, lines: [], startedAt: '', endedAt: '', code: null, change: null };
  let courier = await cloud.courier().catch(() => null);
  /** Takes in one result of the daily run: locked, as it is on GitHub, or open. */
  async function takeIn(name, text) {
    let result;
    try { result = JSON.parse(text); if (result.key && result.data) result = JSON.parse(await unlock(result, db.settings.key)); } catch { throw new Problem(`${name} could not be read. It is not a result of the daily run, or it was locked for another panel.`); }
    if (!Array.isArray(result.raises) || !result.runAt) throw new Problem(`${name} is not a result of the daily run.`);
    const got = api.take(result);
    db.settings.lastResult = [db.settings.lastResult ?? '', name].sort().at(-1);
    db.save('settings');
    state.lines.push(`${name.slice(0, 10)}: ${got.added} new, ${got.updated} seen again, ${got.matched} matched to your sheet`, ...(result.problems ?? []).map((problem) => `PROBLEM: ${problem}`), ...(result.left ? [`${result.left} pages were left for the next run, because the time was up`] : []));
    return got;
  }
  async function look() {
    if (state.running) return;
    Object.assign(state, { running: true, lines: [], startedAt: new Date().toISOString(), change: null });
    const total = { added: 0, updated: 0, matched: 0 };
    try {
      for (const { name, text, ids } of await cloud.results()) {
        const got = await takeIn(name, text);
        for (const key of Object.keys(total)) total[key] += got[key];
        await settled();
        await cloud.forget(ids);
      }
      courier = await cloud.courier();
      Object.assign(state, { code: 0, change: total });
    } catch (error) {
      state.code = 1;
      state.lines.push(error.message);
      throw error;
    } finally {
      Object.assign(state, { running: false, endedAt: new Date().toISOString() });
    }
  }

  const api = createApi({
    db,
    runner: { online: true, configured: () => true, state: () => state, start: look, stop: () => {} },
    files: { place: 'your panel', save: (name, content) => { made.set(name, content); cloud.saveFile(name, content).catch((error) => notice(error.message, { failed: true })); } },
  });
  const made = new Map(); // files from this visit, so they open at once
  useAnswers(async (path, query, body) => {
    const answers = body ? api.POST : api.GET;
    if (!Object.hasOwn(answers, path)) throw new Error('Not found');
    // Copied both ways, so a screen can never change your data by accident.
    return structuredClone(await answers[path](structuredClone(body ?? Object.fromEntries(Object.entries(query).filter(([, v]) => v !== undefined && v !== null && v !== '').map(([k, v]) => [k, String(v)])))));
  });
  useFiles(async (name) => {
    const content = made.get(name) ?? await cloud.readFile(name);
    if (!content) throw new Error('This file is not here any more. Make it again.');
    await saveAs(name, content);
  });
  Object.assign(extras, {
    repo: REPO, courier: () => courier, savedCopy: () => db.settings.savedCopy ?? '',
    saveCopy: async () => {
      await saveAs(`filedfirst-copy-${localToday()}.json`, JSON.stringify({ kind: KIND, made: localToday(), data: Object.fromEntries(PARTS.map((name) => [name, db[name]])) }));
      db.settings.savedCopy = localToday();
      db.save('settings');
    },
    openCopy: () => pick('.gz,.json,application/json,application/gzip', (file) => act(async () => {
      const copy = await readCopy(file);
      dialog('Replace what is in your panel?', h('p', {}, `The copy is from ${copy.made ?? 'an unknown day'} and has ${plural(copy.data.raises.length, 'raise')}, ${plural(copy.data.clients?.length ?? 0, 'client')} and ${plural(copy.data.leads?.length ?? 0, 'lead')}. Everything you changed since then is lost. If you are not sure, save a copy first.`), (close) => [h('button', { onClick: () => act(async () => { Object.assign(db, full(copy.data)); db.save(...PARTS); await settled(); location.reload(); }) }, 'Replace'), h('button', { class: 'plain', onClick: close }, 'Cancel')]);
    })),
    openResult: () => pick('.json,application/json', (file) => act(async () => { state.lines = []; const got = await takeIn(file.name, await file.text()); await settled(); await show(); notice(got.added ? `${plural(got.added, 'new raise')} came in` : 'Nothing new in this result'); })),
    erase: () => dialog('Delete everything in your panel?', h('p', {}, 'This removes your raises, clients, leads and sales from your Claude account. Save a copy first: without one, they are gone.'), (close) => [h('button', { onClick: () => act(async () => { waiting.clear(); await cloud.erase(); location.reload(); }) }, 'Delete everything'), h('button', { class: 'plain', onClick: close }, 'Cancel')]),
  });

  status('Everything is saved');
  if (readdress(db, localToday())) db.save('todos', 'settings');
  await look().catch(() => { /* shown on the Run page */ });
  await show();
  if (state.change?.added) notice(`${plural(state.change.added, 'new raise')} came in`);
}

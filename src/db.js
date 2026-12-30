// The private database: plain JSON files in a folder BESIDE the project, never inside it. The project folder is public on GitHub.
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { gunzipSync } from 'node:zlib';

const FILES = {
  raises: [], // every raise: your main sheet plus what the scraper finds
  firms: [], // your investor firms
  names: {}, // the ways an investor's name is written -> firm id
  people: [], // partners at those firms. For your own use only: never copied into client files
  clients: [], leads: [], sales: [], checks: [], todos: [], runs: [], briefs: [],
  settings: {},
};
const KEEP_BACKUPS = 14;

export const privateFolder = (home) => resolve(process.env.PRIVATE_DIR ?? join(home, '..', 'filedfirst-private'));

/** Written to a second file first, so a power cut cannot leave half a file. */
export function saveFile(file, text) {
  writeFileSync(file + '.tmp', text);
  renameSync(file + '.tmp', file);
}
const today = () => new Date().toISOString().slice(0, 10);
const oneLineEach = (value) => (Array.isArray(value) ? `[\n${value.map((item) => JSON.stringify(item)).join(',\n')}\n]\n` : JSON.stringify(value, null, 1) + '\n');

export function openDb(folder) {
  const db = join(folder, 'db'), seed = join(folder, 'start'), backups = join(folder, 'backup'), inbox = join(folder, 'inbox');
  for (const path of [db, inbox]) mkdirSync(path, { recursive: true });
  // The same private file that the online panel opens can start this one.
  const copy = ['filedfirst-private.gz', 'new-raises-private.gz'].map((name) => join(folder, name)).find(existsSync) ?? '', fresh = !readdirSync(db).some((file) => file.endsWith('.json')) && existsSync(copy) ? JSON.parse(gunzipSync(readFileSync(copy))).data : null;
  const data = {};
  for (const [name, empty] of Object.entries(FILES)) {
    const file = join(db, `${name}.json`), start = join(seed, `${name}.json.gz`);
    if (existsSync(file)) {
      try {
        data[name] = JSON.parse(readFileSync(file, 'utf8'));
      } catch {
        throw new Error(`${file} is damaged. Copy ${name}.json from the newest folder in ${backups} over it, then start again.`);
      }
    } else data[name] = fresh ? fresh[name] ?? structuredClone(empty) : existsSync(start) ? JSON.parse(gunzipSync(readFileSync(start))) : structuredClone(empty);
  }

  /** Before the first change of each day, the files as they were are copied to backup/. */
  function backUp() {
    const folderToday = join(backups, today());
    if (existsSync(folderToday)) return;
    const files = readdirSync(db).filter((file) => file.endsWith('.json'));
    if (!files.length) return;
    mkdirSync(folderToday, { recursive: true });
    for (const file of files) copyFileSync(join(db, file), join(folderToday, file));
    for (const old of readdirSync(backups).filter((name) => /^\d{4}-\d\d-\d\d$/.test(name)).sort().slice(0, -KEEP_BACKUPS)) rmSync(join(backups, old), { recursive: true });
  }

  const save = (...names) => {
    backUp();
    for (const name of names) saveFile(join(db, `${name}.json`), oneLineEach(data[name]));
  };

  let last = 0;
  const newId = (prefix) => `${prefix}${(last = Math.max(Date.now(), last + 1)).toString(36)}`;
  return {
    ...data, folder, save, newId,
    /** What the scraper leaves for the admin panel, oldest first. Each is taken once. */
    inbox: () => readdirSync(inbox).filter((file) => file.endsWith('.json')).sort().map((file) => ({
      read: () => JSON.parse(readFileSync(join(inbox, file), 'utf8')),
      done: () => { mkdirSync(join(inbox, 'done'), { recursive: true }); renameSync(join(inbox, file), join(inbox, 'done', file)); },
    })),
  };
}

/** The scraper never touches the database files while the panel may be open. It leaves its results here instead. */
export function leaveInInbox(folder, result) {
  const inbox = join(folder, 'inbox');
  mkdirSync(inbox, { recursive: true });
  const file = join(inbox, `${new Date().toISOString().replace(/[:.]/g, '-')}.json`);
  saveFile(file, JSON.stringify(result));
  return file;
}

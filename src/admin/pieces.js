// Prepares documents for the panel's private database, so that they can be put there from outside.
//   node src/admin/pieces.js data <copy of the panel> <empty folder>          everything a new panel starts with
//   node src/admin/pieces.js results <store/panel> <last result> <folder>     locked results of the daily run that are newer than the last one
// Each document becomes one file, and list.json says which path each file belongs to.
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { unzipped } from '../lock.js';
import { openCloud } from './ui/cloud.js';

const LETTERS = 180_000;

/** The documents of a panel with this data, exactly as the panel itself writes them: Map(path, document). */
export async function documentsOf(data) {
  const docs = new Map(), doc = (path) => ({ get: async () => ({ exists: docs.has(path), data: () => docs.get(path) }), set: async (value) => { docs.set(path, value); }, delete: async () => { docs.delete(path); } });
  await openCloud({ doc }, 'start').save(Object.keys(data), data);
  return docs;
}

/** One result of the daily run in pieces that fit into the database. */
export function piecesOf(name, text) {
  const n = Math.ceil(text.length / LETTERS);
  return new Map(Array.from({ length: n }, (_, k) => [`inbox/${name.replace(/\.json$/, '')}-${k}`, { name, k, n, text: text.slice(k * LETTERS, (k + 1) * LETTERS) }]));
}

export function writeDocuments(docs, folder) {
  mkdirSync(folder, { recursive: true });
  const list = [...docs].map(([path, value], i) => { const file = join(resolve(folder), `${String(i).padStart(3, '0')}.json`); writeFileSync(file, JSON.stringify(value)); return { path, file, size: JSON.stringify(value).length }; });
  writeFileSync(join(folder, 'list.json'), JSON.stringify(list, null, 1) + '\n');
  return list;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const [, , what, from, ...rest] = process.argv;
  let docs = new Map();
  if (what === 'data') {
    const raw = new Uint8Array(readFileSync(from)), copy = JSON.parse(raw[0] === 0x1f ? await unzipped(raw) : new TextDecoder().decode(raw));
    docs = await documentsOf(copy.data);
  } else if (what === 'results') {
    for (const name of (existsSync(from) ? readdirSync(from) : []).filter((file) => file.endsWith('.json') && file > (rest[0] ?? '')).sort()) for (const [path, value] of piecesOf(name, readFileSync(join(from, name), 'utf8'))) docs.set(path, value);
  } else throw new Error('Use "data" or "results". See the top of this file.');
  const list = writeDocuments(docs, rest.at(-1));
  console.log(`${list.length} documents, ${Math.round(list.reduce((sum, d) => sum + d.size, 0) / 1024)} KB`);
}

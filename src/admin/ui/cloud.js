// Keeps the panel's data in the private database that belongs to this page, inside the owner's Claude account. Signing in to Claude
// is the login: only the owner can open the page, and the database answers only to the owner (see RULES).
//
// Every list is cut into blocks. A block is compressed and never changes: new content gets a new name. The document panel/state says
// which blocks are current, and it is written last. So a change is saved completely, or not at all.
import { toBytes, toText, unzipped, zipped } from '../../lock.js';

export const RULES = [{ path: '', read: 'owner', write: 'owner' }];
const ITEMS = 400, LETTERS = 180_000; // items in a block, and letters in one document (the database takes 256 KB)
const SAY = {
  quota_exceeded: 'The database is full. Save a copy under Run, then write to me about it.', invalid_argument: 'The database refused this change. Are you signed in with the account that owns this page?',
  revoked: 'The connection to your data was lost. Reload the page.', not_granted: 'The connection to your data was lost. Reload the page.', resource_exhausted: 'The database is busy. Wait a minute and try again.', unavailable: 'The database does not answer. Check your internet connection.',
};
const pause = (ms) => new Promise((done) => { setTimeout(done, ms); });
const cut = (list, size) => Array.from({ length: Math.ceil(list.length / size) }, (_, i) => list.slice(i * size, (i + 1) * size));
const nameOf = async (text) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)))].slice(0, 12).map((b) => b.toString(16).padStart(2, '0')).join('');

/** Waits a moment and tries again when the database is busy. */
async function steady(work) {
  for (let turn = 0; ; turn++) {
    try { return await work(); } catch (error) {
      if (turn >= 4 || !['unavailable', 'resource_exhausted'].includes(error?.code)) throw new Error(SAY[error?.code] ?? `The database reported a problem (${error?.message ?? error}).`);
      await pause(400 * 2 ** turn + Math.random() * 300);
    }
  }
}
/** Does the same thing for many items, six at a time. */
async function each(items, work) { const left = [...items]; await Promise.all(Array.from({ length: 6 }, async () => { while (left.length) await work(left.shift()); })); }

/** db: from claude.use('db'). me: a name for this open page, so that two open pages never overwrite each other. */
export function openCloud(db, me) {
  const state = db.doc('panel/state'), active = db.doc('panel/active');
  let known = { rev: 0, parts: {}, trash: [] };
  const used = (parts) => new Map(Object.values(parts).flatMap((part) => part.blocks.map((b) => [b.id, b])));
  const pieces = (block) => Array.from({ length: block.n }, (_, k) => `${block.id}-${k}`);
  const mine = async () => { const now = await steady(() => active.get()); return !now.exists || now.data().holder === me; };

  /** Everything that is saved, or null when nothing is. */
  async function load() {
    const now = await steady(() => state.get());
    if (!now.exists) return null;
    known = { trash: [], ...structuredClone(now.data()) };
    const found = new Map();
    await each([...used(known.parts).values()], async (block) => {
      const parts = await Promise.all(pieces(block).map((id) => steady(() => db.doc(`blocks/${id}`).get())));
      if (parts.some((p) => !p.exists)) throw new Error('A part of your data is missing. Open your last copy, or write to me about it.');
      found.set(block.id, JSON.parse(await unzipped(toBytes(parts.map((p) => p.data().z).join('')))));
    });
    return Object.fromEntries(Object.entries(known.parts).map(([name, part]) => [name, part.list ? part.blocks.flatMap((b) => found.get(b.id)) : found.get(part.blocks[0].id)]));
  }

  /** Saves the parts with these names. Blocks that are already there are not sent again. */
  async function save(names, data) {
    const parts = { ...known.parts }, there = used(known.parts), fresh = [];
    for (const name of names) {
      const list = Array.isArray(data[name]), blocks = [];
      for (const group of list ? cut(data[name], ITEMS) : [data[name] ?? {}]) {
        const text = JSON.stringify(group), id = await nameOf(text);
        if (!there.has(id)) {
          const letters = cut(toText(await zipped(text)), LETTERS);
          there.set(id, { id, n: letters.length });
          fresh.push(...letters.map((z, k) => [`${id}-${k}`, z]));
        }
        blocks.push(there.get(id));
      }
      parts[name] = { list, blocks };
    }
    if (!(await mine())) throw Object.assign(new Error('This panel was opened somewhere else, so the last change here was not saved.'), { elsewhere: true });
    await each(fresh, ([id, z]) => steady(() => db.doc(`blocks/${id}`).set({ z })));
    const keep = used(parts), old = [...new Set([...(known.trash ?? []), ...[...used(known.parts).values()].filter((b) => !keep.has(b.id)).flatMap(pieces)])].filter((id) => !keep.has(id.split('-')[0]));
    const next = { rev: known.rev + 1, saved: new Date().toISOString(), parts, trash: old };
    await steady(() => state.set(next));
    known = next;
    // Old blocks are only waste now. If this fails, the next save tries again.
    await each(old, (id) => db.doc(`blocks/${id}`).delete()).then(() => { known = { ...known, trash: [] }; }, () => {});
  }

  return {
    load, save, mine,
    claim: () => steady(() => active.set({ holder: me, at: new Date().toISOString() })),
    /** Calls gone() when the panel is opened in another tab or on another device. */
    watch: (gone) => active.onSnapshot((now) => { if (now.exists && !now.metadata.fromCache && !now.metadata.hasPendingWrites && now.data().holder !== me) gone(); }, () => {}),

    /** Finished briefs and reports. content: a page as text, or a spreadsheet as bytes. */
    async saveFile(name, content) {
      const page = typeof content === 'string', letters = cut(toText(page ? await zipped(content) : content), LETTERS);
      await each(letters.map((z, k) => [k, z]), ([k, z]) => steady(() => db.doc(`files/${name}-${k}`).set({ name, k, n: letters.length, page, z })));
    },
    async readFile(name) {
      const first = await steady(() => db.doc(`files/${name}-0`).get());
      if (!first.exists) return null;
      const { n, page } = first.data(), rest = await Promise.all(Array.from({ length: n - 1 }, (_, k) => steady(() => db.doc(`files/${name}-${k + 1}`).get()))), bytes = toBytes([first, ...rest].map((p) => p.data()?.z ?? '').join(''));
      return page ? unzipped(bytes) : bytes;
    },

    /** Results of the daily run that were brought here, oldest first: [{ name, text, ids }]. One that is not complete yet is left alone. */
    async results() {
      const all = new Map();
      for (const doc of (await steady(() => db.collection('inbox').get())).docs) { const d = doc.data(); all.set(d.name, [...(all.get(d.name) ?? []), { id: doc.id, ...d }]); }
      return [...all].filter(([, list]) => list.length === list[0].n).map(([name, list]) => ({ name, ids: list.map((p) => p.id), text: list.sort((a, b) => a.k - b.k).map((p) => p.text).join('') })).sort((a, b) => a.name.localeCompare(b.name));
    },
    forget: (ids) => each(ids, (id) => steady(() => db.doc(`inbox/${id}`).delete())),
    /** What the daily helper last did: { at, last, problem } */
    courier: async () => (await steady(() => db.doc('panel/courier').get())).data() ?? null,

    async erase() {
      for (const name of ['blocks', 'files', 'inbox']) for (let list; (list = (await steady(() => db.collection(name).limit(200).get())).docs).length;) await each(list, (doc) => steady(() => db.doc(`${name}/${doc.id}`).delete()));
      await steady(() => state.delete());
      known = { rev: 0, parts: {}, trash: [] };
    },
  };
}

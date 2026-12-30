// Builds the panel as a small folder of files for a private page in Claude: the page, and only the files it really imports.
// Run: node src/admin/publish.js   (writes dist-panel/)
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, posix, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

/** Follows every import from the first file. Anything that needs Node would fail in a browser, so the build stops there. */
export function modulesOf(root, first) {
  const found = new Set(), queue = [first];
  for (let file; (file = queue.shift()); ) {
    if (found.has(file)) continue;
    found.add(file);
    for (const [, target] of readFileSync(join(root, file), 'utf8').matchAll(/(?:^(?:import|export)\s[^;]*?from\s|^import\s|\bimport\()'([^']+)'/gm)) {
      if (!target.startsWith('.')) throw new Error(`${file} imports "${target}", which does not exist in a browser`);
      queue.push(posix.join(posix.dirname(file), target));
    }
  }
  return [...found];
}

const ABOUT = 'The private admin panel of FiledFirst, a website about startups that just raised money. The owner approves new raises, writes weekly lists for clients, keeps track of leads and sales, and copies ready posts. A manila sidebar with ten pages, tables and forms on white. Also called an admin dashboard, back office or CRM.';

export function buildPanel({ root, out }) {
  const ui = 'src/admin/ui';
  rmSync(out, { recursive: true, force: true });
  for (const file of [...modulesOf(root, `${ui}/app.js`), `${ui}/style.css`]) { mkdirSync(join(out, dirname(file)), { recursive: true }); cpSync(join(root, file), join(out, file)); }
  for (const file of ['favicon.svg', 'archivo.woff2']) cpSync(join(root, 'site-assets', file), join(out, file));
  const page = readFileSync(join(root, ui, 'index.html'), 'utf8').replace('<html lang="en">', '<html lang="en" data-panel="online">').replace('</title>', `</title>\n<meta name="claude:search" content="${ABOUT}">`);
  writeFileSync(join(out, 'index.html'), page);
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const root = fileURLToPath(new URL('../..', import.meta.url)), out = join(root, 'dist-panel');
  buildPanel({ root, out });
  console.log(`Built ${out}`);
}

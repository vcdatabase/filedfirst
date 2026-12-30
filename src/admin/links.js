// Where the public website and its code live. The website's own settings are in site.config.json; a test checks that both agree.
export const NAME = 'FiledFirst';
export const SITE = 'https://vcdatabase.github.io/filedfirst';
export const REPO = 'https://github.com/vcdatabase/filedfirst';

/** The website went to another GitHub account than first planned. The owner's list and settings may still have the old address. */
export function readdress(db, today) {
  const old = JSON.stringify([db.todos, db.settings.site]);
  const right = (text) => (typeof text === 'string' ? text.replaceAll('https://pkprojectstartups.github.io/filedfirst', SITE).replaceAll('https://github.com/pkprojectstartups/filedfirst', REPO) : text);
  for (const todo of db.todos) {
    if (todo.setup === 'repo') Object.assign(todo, { done: todo.done || today, link: REPO, notes: '' }); // it exists now
    else todo.link = right(todo.link);
    if (todo.setup === 'pages' && !todo.done) todo.done = today; // the website went live on December 30, 2026
  }
  db.settings.site = right(db.settings.site);
  return JSON.stringify([db.todos, db.settings.site]) !== old;
}

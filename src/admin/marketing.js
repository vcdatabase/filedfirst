// Writes posts and listing texts from the owner's own numbers. He reads, changes and posts each one himself; this never posts anything.
import { WIDE, addDays, daysBetween, median, shortUsd } from '../intel/clean.js';
import { changes, describe, investors } from '../intel/market.js';
import { inline, marketName, slugOf } from '../website/names.js';
import { NAME, SITE } from './links.js';

export const X_LIMIT = 280;
const LINK = 23; // X counts every link as 23 letters
export const lettersOnX = (text) => [...text.replace(/https?:\/\/\S+/g, 'x'.repeat(LINK))].length;
const percent = (share) => `${share >= 0.0995 ? Math.round(share * 100) : Math.round(share * 1000) / 10}%`;
const names = (list) => (list.length < 2 ? list.join('') : `${list.slice(0, -1).join(', ')} and ${list.at(-1)}`);
const amount = (r) => r.amount || shortUsd(r.usd);
const COMMENT = 'The link is in the first comment.';

/** Raises that are in a filing but not in the news, largest first. Doubts that nobody has settled are left out. */
export const quiet = (engine, today) => engine.get().raises.filter((r) => r.origin !== 'sheet' && r.status === 'Filed' && r.decision !== 'no' && !(r.needs === 'decision' && !r.decision) && r.usd && r.about && r.date > addDays(today, -21)).sort((a, b) => b.usd - a.usd);

export function posts(engine, today) {
  const { usable } = engine.get(), list = [];
  if (!usable.length) return list;
  const last = usable.reduce((max, r) => (r.date > max ? r.date : max), ''), year = last.slice(0, 4), own = usable.filter((r) => r.date.startsWith(year)), all = describe(own), size = (stages, name) => { const s = stages.find((x) => x.name === name); return s?.withAmount >= 8 ? shortUsd(s.median) : ''; };

  const three = quiet(engine, today).slice(0, 3);
  if (three.length === 3) list.push({
    id: 'quiet', day: 'Monday', title: 'Raised, but not announced', page: `${SITE}/not-announced/`,
    linkedin: `${three.map((r) => `${r.name} raised ${amount(r)}.`).join(' ')}\n\nI couldn't find an announcement for any of them.\n\nAll three are in filings at the SEC, the US market regulator. A company that raises money privately usually has 15 days to file. The press release can come later, or never.\n\n${three.map((r) => `${r.name}: ${r.about}`).join('\n')}\n\nMy tool reads these filings every night and keeps the startups in one free list. Each one links to its filing, so you can check it yourself.\n\n${COMMENT}`,
    x: `${three.map((r) => `${r.name}: ${amount(r)}`).join('\n')}\n\nAll three told the SEC about a raise. I couldn't find an announcement for any of them.\n\nThe free list, new every day: ${SITE}/not-announced/`,
    check: 'Search the three names in the news once more before you post.', raises: three.map((r) => ({ id: r.id, name: r.name, approved: r.decision === 'yes' })),
  });

  const rounds = ['Pre-Seed', 'Seed', 'Series A', 'Series B', 'Series C'].map((name) => [name, size(all.stages, name)]).filter(([, value]) => value), seeds = all.stages.find((s) => s.name === 'Seed');
  if (rounds.length > 3 && seeds) list.push({
    id: 'rounds', day: 'Tuesday', title: 'How big is a round now?', page: `${SITE}/round-size-checker/`,
    linkedin: `How big is a seed round now?\n\nI counted ${seeds.withAmount.toLocaleString('en-US')} seed rounds from ${year}. The middle one was ${shortUsd(seeds.median)}.\n\n${rounds.map(([name, value]) => `${name}: ${value}`).join('\n')}\n\nThese are the middle rounds, not averages. A few huge rounds pull an average up, so it tells a founder very little.\n\nRaising now? You can compare your round with others in your market. It's free, and there is no sign-up.\n\n${COMMENT}`,
    x: `The middle startup round in ${year}:\n\n${rounds.map(([name, value]) => `${name}: ${value}`).join('\n')}\n\nMedians, from ${all.withAmount.toLocaleString('en-US')} raises. Compare yours: ${SITE}/round-size-checker/`,
    check: `Counted from your ${all.count.toLocaleString('en-US')} raises of ${year}, up to ${last}.`,
  });

  const markets = all.sectors.filter((s) => !WIDE.has(s.name) && s.count >= 100), week = Math.floor(daysBetween('2026-01-05', today) / 7);
  if (markets.length) {
    const market = markets[((week % markets.length) + markets.length) % markets.length], part = own.filter((r) => r.sectors.includes(market.name)), m = describe(part), who = investors(part, last).slice(0, 3), common = [...m.stages].filter((s) => s.name !== 'Not stated').sort((a, b) => b.count - a.count)[0], name = marketName(market.name), slug = slugOf(name);
    const facts = [`Middle raise: ${shortUsd(m.median)}`, size(m.stages, 'Seed') && `Middle seed round: ${size(m.stages, 'Seed')}`, size(m.stages, 'Series A') && `Middle Series A: ${size(m.stages, 'Series A')}`, common && `Most common round: ${common.name}`].filter(Boolean);
    list.push({
      id: 'market', day: 'Wednesday', title: `One market in numbers: ${name}`, page: `${SITE}/markets/${slug}/`,
      linkedin: `${name} startups in ${year}, from ${m.count.toLocaleString('en-US')} raises:\n\n${facts.join('\n')}\nBusiest investors: ${who.map((i) => `${i.name} (${i.count})`).join(', ')}\nMost raises: ${names(m.countries.slice(0, 3).map((c) => `${c.name} (${percent(c.share)})`))}\n\nDoes this match what you see?\n\n${COMMENT}`,
      x: `${name} startups in ${year}, from ${m.count.toLocaleString('en-US')} raises:\n\n${facts.slice(0, 3).join('\n')}\nBusiest investor: ${who[0]?.name ?? ''}\n\nMore: ${SITE}/markets/${slug}/`,
      check: 'The market changes every week.',
    });
  }

  const active = investors(own, last).sort((a, b) => b.last90 - a.last90 || b.count - a.count).slice(0, 7), faster = active.filter((i) => i.previous90 >= 5 && i.last90 >= i.previous90 * 1.5)[0];
  if (active.length > 4) list.push({
    id: 'investors', day: 'Thursday', title: 'Who is investing right now', page: `${SITE}/investors/`,
    linkedin: `Who is investing the most right now?\n\nStartup raises in the last 90 days, counted from my records:\n\n${active.map((i, n) => `${n + 1}. ${i.name}: ${i.last90}`).join('\n')}\n${faster ? `\n${faster.name} sped up. It was ${faster.previous90} in the 90 days before.\n` : ''}\nIf you are raising, look at who invested last month. A list from last year won't tell you who has stopped.\n\n${COMMENT}`,
    x: `Startup raises in the last 90 days:\n\n${active.slice(0, 5).map((i, n) => `${n + 1}. ${i.name}: ${i.last90}`).join('\n')}\n\n100 investors, and what they back: ${SITE}/investors/`,
    check: `The 90 days end on ${last}, the newest raise you approved.`,
  });

  const from = own.reduce((min, r) => (r.date < min ? r.date : min), last), middle = addDays(from, Math.floor(daysBetween(from, last) / 2)), moves = changes(own.filter((r) => r.date > middle), own.filter((r) => r.date <= middle)).filter((c) => !WIDE.has(c.name) && c.kind === 'sector'), up = moves.filter((c) => c.shareNow > c.shareThen)[0], other = moves.filter((c) => c !== up);
  if (up) list.push({
    id: 'change', day: 'Friday', title: 'What changed this year', page: `${SITE}/reports/startup-funding-${year}/`,
    linkedin: `${marketName(up.name)} takes a bigger share of startup raises than it did at the start of ${year}.\n\nFirst half: ${percent(up.shareThen)} of all raises.\nSecond half: ${percent(up.shareNow)}.\n${other.length ? `\nAlso: ${other.slice(0, 3).map((c) => `${inline(marketName(c.name))} went from ${percent(c.shareThen)} to ${percent(c.shareNow)}`).join(', ')}.\n` : ''}\nI compared shares and not counts, so a quiet month can't look like a trend.\n\nWhat do you think is behind it?\n\n${COMMENT}`,
    x: `${marketName(up.name)} went from ${percent(up.shareThen)} to ${percent(up.shareNow)} of startup raises between the first and the second half of ${year}.\n\nWhat ${all.count.toLocaleString('en-US')} raises show: ${SITE}/reports/startup-funding-${year}/`,
    check: 'Only changes that are too big to be chance are used.',
  });
  return list;
}

/** Texts for places where people look for new products. Free places only. */
export function listings(engine) {
  const { usable } = engine.get(), count = usable.length.toLocaleString('en-US'), middleSeed = shortUsd(median(usable.filter((r) => r.stage === 'Seed' && r.usd).map((r) => r.usd)));
  return [
    { where: 'Email to people who already bought from you', link: 'https://gumroad.com/emails', texts: [['Subject', 'New and free: see who raised before the news'], ['Email', `Hi,\n\nYou bought startup or investor data from me, so I want you to see this first.\n\nI built ${NAME}. Every night it reads new filings at the SEC, the US market regulator, and keeps the startups. You see who just raised money, how much, and whether it has been announced. The website is free:\n${SITE}/?utm_source=gumroad&utm_medium=email&utm_campaign=launch\n\nYou can also open the busiest investors of the year and see their newest deals.\n\nWould a short list for your market help, every Monday? Reply with the market, for example "fintech in Europe". The first list is free, and I make it myself.\n\nPankaj`]] },
    { where: 'Product Hunt', link: 'https://www.producthunt.com/posts/new', texts: [['Tagline, up to 60 letters', 'See which startups raised, before the news does'], ['Description, up to 260 letters', `${NAME} reads new SEC filings every day, keeps the startups and checks who has announced it. See who just raised and how big a normal round is in your market. Free, no sign-up.`], ['Your first comment', `Hi, I'm Pankaj, a solo founder in India.\n\nI sell lists of funded startups. By the time a raise is in the news, everyone else has seen it too, so I looked for an earlier source.\n\nIn the US, a company that raises money privately usually has 15 days to tell the SEC. So the filing is often there before the press release. But most of these filings come from funds and property deals, and they don't say what the company does.\n\n${NAME} reads them every night, throws out the funds, finds the company's website and looks for an announcement. Every raise links to its filing.\n\nIt isn't perfect. Some startups never file, and I can miss an announcement. If you find a mistake, tell me and I'll fix it.\n\nWhat would make this useful for your work?`]] },
    { where: 'Hacker News, as Show HN', link: 'https://news.ycombinator.com/submit', texts: [['Title', `Show HN: ${NAME} – startup raises from SEC filings, checked against the news`], ['Your first comment', `I built this because Form D filings are public and early, but hard to use: most are from funds and property deals, and the form gives no website, round or description.\n\nA small Node program runs once a day on GitHub Actions. It reads the SEC's daily index, parses the XML, and sorts filings with written rules (no language model). Then it looks for the company's own website and for an announcement. A website is shown only if the page proves it is the same company.\n\nThe site is static. The round sizes come from ${count} announced raises that I collected this year. The middle seed round was ${middleSeed}.\n\nKnown gaps: companies that never file, late filers, and announcements that I miss. I'd like to hear where the sorting rules get it wrong.`]] },
    { where: 'Startup directories', link: '', texts: [['Short text', `${NAME} shows startups that just raised money, from their SEC filings, and marks the ones without an announcement.`], ['Long text', `${NAME} reads new SEC Form D filings every day, leaves out funds and property deals, and shows the startups: who they are, how much they raised, when the first money came in, and whether it has been announced. Every raise links to its filing. You can also see typical round sizes for 65 markets, the most active investors, and compare your own round. The website is free. A weekly list for one market is a paid service.`], ['Where to add it', 'BetaList (betalist.com), Indie Hackers (indiehackers.com), SaaSHub (saashub.com), AlternativeTo (alternativeto.net, as an alternative to Crunchbase)']] },
  ];
}

/** The first two weeks. day: days after the start. */
export const PLAN = [
  [0, 'Email the people who already bought from you', 'They know you and they pay for this kind of data, so this comes before any public launch. The text is ready.', '#marketing/places'],
  [0, 'Show the site to five people', 'Ask each one: what is this, and what would you click first? Fix what confuses them before you tell anyone else.', '#marketing'],
  [0, 'Tell Google about the site', `Open Google Search Console, add ${SITE}/ as a "URL prefix", and submit sitemap.xml. New sites take weeks to appear.`, 'https://search.google.com/search-console'],
  [1, 'Write to the buyers who wrote to you', 'They already know you. Offer each one a free list for their market.', '#leads'],
  [1, 'Post "Raised, but not announced" on LinkedIn', 'The text is under Marketing. Put the link in the first comment, and answer every comment the same day.', '#marketing/posts'],
  [2, 'Write to 20 people who sell to startups, every working day', 'Recruiters, agencies and software sellers from your own connections. One market each, with a free list.', '#leads'],
  [6, 'Post on Hacker News', 'Tuesday to Thursday, in the morning in New York. Stay for three hours to answer questions. Post it once.', '#marketing/places'],
  [8, 'Post on Product Hunt', 'The texts are ready. Ask people for their opinion, never for votes: Product Hunt does not allow that.', '#marketing/places'],
  [9, 'Add the site to four directories', 'The texts are ready under Marketing.', '#marketing/places'],
  [13, 'Look at the numbers and choose', 'How many free lists did you send, and how many people paid? Keep what sold and drop the rest.', '#money'],
];

/** What an income per day means in customers. prices: [{ name, price, monthly }] */
export const perDay = (daily, prices) => ({ daily, month: daily * 30, offers: prices.filter((p) => p.price > 0).map((p) => {
  const needed = Math.ceil((daily * (p.monthly ? 30 : 1)) / p.price), dollars = `$${p.price.toLocaleString('en-US')}`;
  return { ...p, needed, text: p.monthly ? `${needed.toLocaleString('en-US')} clients who pay ${dollars} a month at the same time` : p.price > daily ? `one sale of ${dollars} every ${Math.floor(p.price / daily) > 1 ? `${Math.floor(p.price / daily)} days` : 'day'}` : `${needed} ${needed === 1 ? 'sale' : 'sales'} of ${dollars} every day` };
}) });

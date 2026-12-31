import assert from 'node:assert/strict';
import { execFile, execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { inflateRawSync } from 'node:zlib';
import { createPanel } from '../src/admin/server.js';
import { check, groupNews, matches } from '../src/combine.js';
import { readAnnouncement, readInvestors } from '../src/extract.js';
import { findRound, readPlace, writeAmount } from '../src/values.js';
import { verdict } from '../src/verdict.js';
import { readHtml } from '../src/html.js';
import { readMyList } from '../src/investors.js';
import { findInMyList, readCsv } from '../src/mylist.js';
import { domainGuesses, nameKey, shortKey } from '../src/names.js';
import { readFeed, readPrNewswire } from '../src/news.js';
import { proves, readDetails } from '../src/site.js';
import { allowedBy } from '../src/web.js';
import { aged } from './aged.js';

const here = fileURLToPath(new URL('.', import.meta.url));
const names = (text, company, role) => readInvestors([text], { company, year: '2026' }).filter((i) => !role || i.role === role).map((i) => i.name);

// ---------- Reading real announcement sentences ----------

test('reads investors from real sentences', () => {
  const quantivly = 'Quantivly, an AI-native radiology operations intelligence company, today announced a $7.5 million Series A financing led by Health Enterprise Partners (HEP), with participation from Nina Capital, One Way Ventures, InHealth Ventures, 25Madison, BoxOne Ventures, and Lair East Labs.';
  assert.deepEqual(names(quantivly, 'Quantivly', 'Lead'), ['Health Enterprise Partners']);
  assert.deepEqual(names(quantivly, 'Quantivly', 'Participant'), ['Nina Capital', 'One Way Ventures', 'InHealth Ventures', '25Madison', 'BoxOne Ventures', 'Lair East Labs']);
  assert.deepEqual(names('Sourcerer today announced a $5.8 million seed round led by a16z speedrun. Breakwater Ventures, Madrona Pioneer Fund, Launch, Monte Carlo Capital, Rebellion Ventures and Rule30 also invested, joined by additional angel investors.', 'Sourcerer'),
    ['a16z speedrun', 'Breakwater Ventures', 'Madrona Pioneer Fund', 'Launch', 'Monte Carlo Capital', 'Rebellion Ventures', 'Rule30']);
  assert.deepEqual(names('Aniai announced it has raised $15 million in a Series A round from DI Dongil, a South Korean industrial manufacturer, bringing its total funding to approximately $34 million.', 'Aniai'), ['DI Dongil']);
  assert.deepEqual(names('The round was led by MVM, with Blue Venture Fund and Sandbox Clinical Ventures joining as new investors. Existing investors Lyndon Rive, Advanced MedTech Investments Pte. Ltd., and MedVenture Partners, Inc. also participated.', 'SonoMotion'),
    ['MVM', 'Blue Venture Fund', 'Sandbox Clinical Ventures', 'Lyndon Rive', 'Advanced MedTech Investments', 'MedVenture Partners']);
});

test('reads sentences that were not used to write the rules', () => {
  assert.deepEqual(names('The round was led by Root Ventures, with participation from Discipulus Ventures, Acequia Capital, Mana Ventures, and various angel investors.', 'Autofac Industries'), ['Root Ventures', 'Discipulus Ventures', 'Acequia Capital', 'Mana Ventures']);
  assert.deepEqual(names('The round was led by Fika Ventures, with participation from Bloomberg Beta and MXV Capital. Fourteen Ajax customers also invested in the company personally.', 'Ajax'), ['Fika Ventures', 'Bloomberg Beta', 'MXV Capital']);
  assert.deepEqual(names("VC firm MVM led SonoMotion's Series D financing round, bringing the company's funding to date to over $100m, with Blue Venture Fund and Sandbox Clinical Ventures joining as new investors.", 'SonoMotion'), ['MVM', 'Blue Venture Fund', 'Sandbox Clinical Ventures']);
  assert.deepEqual(names('Existing investors Piva Capital, Science Applications International Corporation (SAIC), and Aramco Ventures participated in the GI Partners-led round.', 'Xage Security'), ['GI Partners', 'Piva Capital', 'Science Applications International', 'Aramco Ventures']);
  assert.deepEqual(names('As part of this investment, Jon Falkenrath of York IE joined the board of directors.', 'vinny'), []);
  assert.deepEqual(names('Mayflower Specialty today announced that it has raised funding from Clocktower Ventures and Antler and added new reinsurance capacity for 2027.', 'Mayflower Specialty'), ['Clocktower Ventures', 'Antler']);
});

test('keeps awkward names whole and ignores other rounds', () => {
  assert.deepEqual(names('The round was co-led by New Enterprise Associates and Partners Group, with New York Life Ventures, Global Founders Capital, and others participating.', 'Acme'), ['New Enterprise Associates', 'Partners Group', 'New York Life Ventures', 'Global Founders Capital']);
  assert.deepEqual(names('The financing follows a $4M seed round led by Old Capital in 2024.', 'Acme'), []);
  assert.deepEqual(names('Acme previously raised $2M from Prior Ventures.', 'Acme'), []);
  assert.deepEqual(names('In 2025, the company closed a round led by Older Capital.', 'Acme'), []);
  assert.deepEqual(names('"We are glad the round was led by Quote Capital," said the CEO.', 'Acme'), []);
  assert.deepEqual(names('The round was led by undisclosed investors with participation from existing investors and several family offices.', 'Acme'), []);
  assert.deepEqual(readInvestors(['The round was led by Fish and Chips Capital.'], { company: 'Acme', known: new Set([nameKey('Fish and Chips Capital')]) }).map((i) => i.name), ['Fish and Chips Capital']);
});

test('reads rounds, amounts and places', () => {
  const rounds = { 'a $2 million pre-seed round': 'Pre-Seed', 'raises $5.8M seed to build': 'Seed', '$1 million seed funding round': 'Seed', 'Series D fundraise': 'Series D', 'closes seed extension round': 'Seed+', 'announced a growth investment in Thedex': 'Growth', 'plants a seed for growth': '', 'a Series F round': 'Series F+' };
  for (const [text, want] of Object.entries(rounds)) assert.equal(findRound(text), want, text);
  const amount = (title, body) => { const a = readAnnouncement(readHtml(`<h1>${title}</h1><p>${body}</p>`)); return a.amount ? writeAmount(a.amount) : a.skip ?? ''; };
  const pad = ' The company will use the money to hire engineers and to grow in new markets over the next year.';
  assert.equal(amount('Acme raises Series A', 'Acme has total funding of $34 million after a $15 million Series A round led by Foo Capital.' + pad), '$15M');
  assert.equal(amount('Malmö-based Crowdster raises €1.68 million', 'Crowdster has raised €1.68 million to expand.' + pad), '€1.68M');
  assert.equal(amount('RunYoung Tech closes over RMB 300 Million in funding', 'RunYoung Tech closed early-stage funding.' + pad), 'CNY300M');
  assert.equal(readPlace('SOMERVILLE, Mass.'), 'Somerville, Massachusetts, United States');
  assert.equal(readPlace('SEOUL, South Korea'), 'Seoul, South Korea');
});

test('leaves out funds, listed companies, sales and round-ups', () => {
  const code = (title, body) => readAnnouncement(readHtml(`<h1>${title}</h1><p>DALLAS, Dec. 1, 2026 /PRNewswire/ -- ${body}</p>`)).code;
  assert.equal(code('Banner Ridge Raises $1.26 Billion in Co-Investment Fund', 'Banner Ridge Partners has completed fundraising for DSCO Fund III.'), 'fund_close');
  assert.equal(code('Calidi Announces Closing of $20 Million Private Placement', 'Calidi Biotherapeutics, Inc. (NYSE American: CLDI) today announced the closing.'), 'public_co');
  assert.equal(code('Sentinel Sells Total Military Management for $90 Million', 'Sentinel today announced the sale of TMM.'), 'm&a');
});

test('decides yes, no or review from the headline', () => {
  const answers = {
    YES: ['Quantivly Raises $7.5 Million Series A', 'Fuse raises $25 million to disrupt aging loan origination systems', 'Latent Raises $80M to Close the Gap Between Diagnosis and Treatment', 'Camo raises $4 million to reclaim the hotel guest room', '42AI comes out of stealth with $62.5M',
      'AI agent startup LangChain hits $3B valuation', 'Fonoa Acquires a Tax Platform and Raises $110M', 'Rebellions closes $400 million pre-IPO round', 'Daniel Ek backs AI researcher’s fusion power startup'],
    REVIEW: ['Hello Sugar Receives Strategic Minority Growth Investment from Charger', 'Crusoe reportedly raises $3 billion', 'Kos Biotechnology Partners Announces Investment in Nectin Therapeutics', 'Greenberg Traurig Represents Mottu in $125M Funding Round'],
    NO: ['The Weekly Notable Startup Funding Report: 12/28/26', 'Hammes Partners expands Investment Committee', 'Crestline Investors Raises $1.25 Billion for Latest NAV Lending Fund', 'Upscale AI in talks to raise at $2 billion valuation', 'Foundry Robotics Secures $40 Million from Erebor Bank',
      'Armakuni Invests $2 Million in Running AI Agents', 'Aries lands $500M in nondilutive funding', 'Afterwind secures €750,000 in commercial partnerships', 'Everful lève 48,5 millions de dollars'],
  };
  for (const [want, titles] of Object.entries(answers)) for (const title of titles) assert.equal(verdict(title).answer, want, title);
});

test('finds the company in different kinds of headline', () => {
  const body = (text) => `<p>${text} ${'More words about the product and the market it serves today. '.repeat(3)}</p>`;
  const company = (title, text, tags) => readAnnouncement(readHtml(`<h1>${title}</h1>${body(text)}`), { title, tags, date: '2026-12-28' }).company;
  assert.equal(company('Malmö-based Crowdster raises €1.68 million to grow', 'Crowdster has raised €1.68 million.'), 'Crowdster');
  assert.equal(company('UK subsea DefenceTech firm Ray Systems secures €299.4k via a SAFE', 'Ray Systems has secured €299.4k in funding.', ['Funding', 'Ray Systems']), 'Ray Systems');
  assert.equal(company('TMRW SPORTS ANNOUNCES SERIES B FUNDING ROUND', 'TMRW Sports, a leader in sports media, announced the close of a Series B round.'), 'TMRW Sports');
  const invests = readAnnouncement(readHtml(`<h1>Cresivus Investment LLC Invests in Thedex Inc., a Silicon Valley-Based AI-Native Security Platform</h1>${body('Cresivus Investment LLC today announced a growth investment in Thedex Inc.')}`), { date: '2026-12-29' });
  assert.deepEqual([invests.company, invests.investors.map((i) => i.name)], ['Thedex', ['Cresivus Investment']]);
});

// ---------- Lists, names, proof ----------

test('reads the lists as the sites publish them', () => {
  const page = `<a href="/news-releases/acme-raises-5m-302975566.html"><div><h3><small>10:54 ET</small> Acme raises $5M seed</h3><p>Acme today announced...</p></div></a>
    <a href="/news-releases/beta-raises-9m-302974906.html"><img alt="x"><h3><small>Dec 28, 2026, 10:05 ET</small> Beta Raises $9M</h3></a><a href="/contact-us/">Contact</a>`;
  assert.deepEqual(readPrNewswire(page, '2026-12-29').map((i) => [i.title, i.date]), [['Acme raises $5M seed', '2026-12-29'], ['Beta Raises $9M', '2026-12-28']]);
  const [item] = readFeed('<?xml version="1.0"?><rss version="2.0"><channel xmlns:dc="x"><item><title>A &amp; B Raises $1M</title><link>https://e.com/1</link><category domain="https://www.globenewswire.com/rss/stock">NYSE:AB</category><pubDate>Tue, 29 Dec 2026 17:49 GMT</pubDate><description><![CDATA[<p>x</p>]]></description></item></channel></rss>');
  assert.deepEqual([item.title, item.date, item.listed], ['A & B Raises $1M', '2026-12-29', true]);
});

test('compares names safely', () => {
  assert.equal(nameKey('BlackCat Bio, Inc.'), nameKey('Blackcat Bio'));
  assert.equal(nameKey('VINNY SOLUTIONS, INC.'), 'vinny solutions');
  assert.equal(shortKey('VINNY SOLUTIONS, INC.'), 'vinny');
  assert.notEqual(nameKey('IA Capital Group'), nameKey('IA Ventures'));
  assert.equal(domainGuesses('Deployable Energy Ltd', ['com'])[0], 'deployable.energy');
  assert.ok(domainGuesses('CRYSTRON TECHNOLOGIES INC.', ['com']).includes('crystrontech.com'));
});

test('a website is accepted only with proof', () => {
  const site = (html) => readHtml(`<html><head><title>Vertical Future</title></head><body>${html}</body></html>`);
  const who = { name: 'Vertical Future Inc.', people: ['Yael Tamar Tsemach'], city: 'Sheboygan', region: 'WISCONSIN', regionCode: 'WI' };
  assert.equal(proves(site('<p>Vertical Future Ltd, London. Vertical farming.</p>'), who), '');
  assert.match(proves(site('<footer>© 2026 Vertical Future Inc.</footer>'), who), /Vertical Future Inc/);
  assert.match(proves(readHtml('<p>2026 Pinakes Limited. All rights reserved.</p>'), { name: 'Pinakes Ltd' }), /Pinakes Ltd/);
  assert.match(proves(site('<p>Our CEO Yael Tsemach</p>'), who), /Yael/);
  assert.match(proves(site('<p>123 Main St, Sheboygan, WI</p>'), who), /Sheboygan/);
});

test('reads details only when they are really stated', () => {
  const page = { ...readHtml(`<html><head><meta name="description" content="Acme makes software that plans production for small factories."></head><body>
    <p>Our partner Foo was founded in 1955.</p><p>Acme was founded in 2021 by two engineers.</p><a href="/careers">Careers</a>
    <a href="https://www.linkedin.com/company/acme-robotics/?trk=x">in</a><a href="https://www.linkedin.com/in/someone">me</a></body></html>`, 'https://acme.com/'), url: 'https://acme.com/' };
  const details = readDetails([page], 'Acme, Inc.');
  assert.deepEqual([details.founded, details.linkedin, details.careers], [2021, 'https://www.linkedin.com/company/acme-robotics/', 'https://acme.com/careers']);
});

test('obeys robots.txt', () => {
  const rules = 'User-agent: *\nDisallow: /search/\nDisallow: /*.pdf$\nAllow: /search/about\n\nUser-agent: BadBot\nDisallow: /';
  assert.equal(allowedBy(rules, '/news'), true);
  assert.equal(allowedBy(rules, '/search/x'), false);
  assert.equal(allowedBy(rules, '/search/about'), true);
  assert.equal(allowedBy(rules, '/a.pdf'), false);
  assert.equal(allowedBy('User-agent: *\nDisallow: /', '/'), false);
  assert.equal(allowedBy('', '/'), true);
});

test('your investor list: exact names match, similar names are only suggested', () => {
  const file = join(mkdtempSync(join(tmpdir(), 'list-')), 'investors.csv');
  writeFileSync(file, '\ufeffID,Title,Website,LinkedIn\r\n1,"MVM Partners",https://mvm.com,\r\n2,"Smith, Jones and Co",https://sj.com,\r\n3,IA Ventures,https://ia.vc,\r\n');
  const mine = readMyList(file);
  assert.equal(findInMyList('MVM Partners LLP', mine).firm.website, 'https://mvm.com');
  assert.deepEqual([findInMyList('MVM', mine).firm, findInMyList('MVM', mine).match], [null, 'Maybe in your list as: MVM Partners']);
  assert.match(findInMyList('GI Partners', mine).match, /New/);
  assert.deepEqual(readCsv('a,"b ""x"", c"\n1,2'), [['a', 'b "x", c'], ['1', '2']]);
});

// ---------- Do the sources agree? ----------

const deal = (changes = {}) => ({ company: 'Xage Security', amount: { value: 65e6, currency: '$' }, round: 'Series C', investors: [], date: '2026-12-09', place: 'Palo Alto, California, United States', text: '', source: 'PR Newswire', kind: 'company', url: 'u', ...changes });
const xage = { name: 'Xage Security, Inc.', city: 'Palo Alto', regionName: 'CALIFORNIA', sold: 65_000_000, people: ['Duncan Greatwood (Director)'] };

test('confirms only when separate sources agree', () => {
  const status = (filing, group) => check(filing, group, filing && matches(filing, '2026-12-28', group)).status;
  assert.equal(status(xage, [deal()]), 'Confirmed');
  assert.equal(status(xage, []), 'Filed');
  assert.equal(status(null, [deal()]), 'Announced');
  assert.equal(status({ ...xage, sold: 35_100_000 }, [deal({ amount: { value: 76e6, currency: '$' } })]), 'Review');
  assert.equal(status(xage, [deal(), deal({ source: 'TechCrunch', kind: 'news', amount: { value: 80e6, currency: '$' } })]), 'Review');
  assert.equal(status(xage, [deal({ amount: null })]), 'Confirmed');
  // Same name, other town, other amount, nobody in common: not the same company.
  assert.equal(status(xage, [deal({ place: 'London', amount: { value: 3e6, currency: '$' } })]), 'Review');
  assert.equal(matches(xage, '2026-12-28', [deal({ company: 'Xage Foods' })]), null);
  assert.equal(matches(xage, '2026-12-28', [deal({ date: '2026-03-01' })]), null);
});

test('articles about one raise are joined, different rounds are not', () => {
  assert.equal(groupNews([deal(), deal({ source: 'VC News Daily', kind: 'copy' }), deal({ company: 'Other' })]).length, 2);
  assert.equal(groupNews([deal(), deal({ round: 'Series D' })]).length, 2);
  assert.equal(groupNews([deal({ kind: 'copy', source: 'VC News Daily' }), deal()])[0][0].source, 'PR Newswire');
});

// ---------- The whole program against a pretend SEC and a pretend internet ----------

const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(new Date());
const longDate = new Date(today + 'T12:00:00Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
const wire = (title, place, text, about, link) => `<html><head><title>${title}</title></head><body><nav><a href="/">PR Newswire</a></nav><main><article><h1>${title}</h1><p>${longDate}, 07:27 ET</p>
  <p>${place}, ${longDate} /PRNewswire/ -- ${text}</p><p>"We are pleased the round was led by Nobody Capital," said the CEO.</p><p>${about[0]}</p><p>${about[1]} For more information, visit <a href="https://edge.prnewswire.com/c/link/?t=0&amp;u=${encodeURIComponent(link)}&amp;a=x">${link}</a>.</p><p>SOURCE ${about[0].slice(6)}</p></article></main><footer>Cision</footer></body></html>`;
const INTERNET = {
  'www.prnewswire.com/news-releases/financial-services-latest-news/venture-capital-list/': `<main>
    <a href="/news-releases/coderabbit-raises-53-million-300000001.html"><h3><small>07:27 ET</small>CodeRabbit Raises $53 Million Series D</h3><p>CodeRabbit today announced</p></a>
    <a href="/news-releases/quantivly-raises-300000002.html"><h3><small>07:27 ET</small>Quantivly Raises $7.5 Million Series A to Increase Access to Medical Imaging</h3><p>Quantivly</p></a>
    <a href="/news-releases/banner-ridge-300000003.html"><h3><small>07:27 ET</small>Banner Ridge Raises $1.26 Billion in Co-Investment Fund</h3><p>x</p></a>
    <a href="/news-releases/old-raises-300000004.html"><h3><small>Jan 2, 2020, 07:27 ET</small>Old Raises $5M Seed</h3><p>x</p></a></main>`,
  'www.prnewswire.com/news-releases/coderabbit-raises-53-million-300000001.html': wire('CodeRabbit Raises $53 Million Series D', 'SAN FRANCISCO', 'CodeRabbit, the AI code review company, today announced a $53 million Series D round led by Test Growth Partners, with participation from Hidden Capital and Listed Ventures.', ['About CodeRabbit', 'CodeRabbit is an AI code review platform for software developers.'], 'https://www.coderabbit.ai/'),
  'www.prnewswire.com/news-releases/quantivly-raises-300000002.html': wire('Quantivly Raises $7.5 Million Series A to Increase Access to Medical Imaging', 'SOMERVILLE, Mass.', 'Quantivly, an AI-native radiology operations intelligence company, today announced a $7.5 million Series A financing led by Health Enterprise Partners (HEP), with participation from Nina Capital.', ['About Quantivly', 'Quantivly is building the world model for radiology operations.'], 'https://www.quantivly.com/'),
  'www.prnewswire.com/news-releases/banner-ridge-300000003.html': wire('Banner Ridge Raises $1.26 Billion in Co-Investment Fund', 'NEW YORK', 'Banner Ridge has completed fundraising for DSCO Fund III.', ['About Banner Ridge', 'An investment firm.'], 'https://banner.example/'),
  'vcnewsdaily.com/': '<a href="https://vcnewsdaily.com/quantivly/venture-capital-funding/abcdef">Quantivly Lands $7.5M Series A Round</a>',
  'vcnewsdaily.com/quantivly/venture-capital-funding/abcdef': `<h2>Quantivly Lands $7.5M Series A Round</h2><div>${today}</div><div>SOMERVILLE, MA, Quantivly, an AI-native radiology operations intelligence company, today announced a $7.5 million Series A financing led by Health Enterprise Partners.</div>`,
  'www.coderabbit.ai/': `<html><head><title>CodeRabbit</title><meta name="description" content="AI code reviews for software teams, built to catch bugs early."></head><body><a href="/careers">Careers</a><a href="/about">About</a><a href="https://www.linkedin.com/company/coderabbitai">LinkedIn</a></body></html>`,
  'www.coderabbit.ai/about': '<p>CodeRabbit was founded in 2023.</p>',
  'www.quantivly.com/': '<html><head><title>Quantivly</title></head><body>Quantivly</body></html>',
  'testgrowthpartners.com/': '<html><head><title>Test Growth Partners</title></head><body><p>We invest in founders.</p><a href="/portfolio">Portfolio</a><a href="https://www.linkedin.com/company/test-growth-partners/">in</a></body></html>',
  'testgrowthpartners.com/portfolio': '<img alt="CodeRabbit">',
  'hiddencapital.com/robots.txt': 'User-agent: *\nDisallow: /',
  'hiddencapital.com/': '<title>Hidden Capital</title><p>We invest. Portfolio: CodeRabbit</p>',
};
const stamp = today.replaceAll('-', ''), EAGLE = `www.businesswire.com/news/home/${stamp}094367/en/Eagle-Wireless-Raises-%2425-Million`;
Object.assign(INTERNET, {
  // Business Wire: a list with one raise, one listed company, one fund and one old release
  'www.businesswire.com/newsroom/subject/funding': `<main>
    <div><div>${longDate} at 9:51 AM</div><div><a href="/${EAGLE.split('/').slice(1).join('/')}"><h2>Eagle Wireless Raises $25 Million Series A</h2></a><div>CLEVELAND--(<a href="https://www.businesswire.com">BUSINESS WIRE</a>)--Eagle Wireless raised $25M led by Ohio Test Fund...</div></div></div>
    <div><div>${longDate} at 9:00 AM</div><a href="/news/home/${stamp}000001/en/Genasys-Closes-Financing"><h2>Genasys Closes $5 Million Financing Round</h2></a><div>SAN DIEGO--(BUSINESS WIRE)--Genasys Inc. (NASDAQ: GNSS), a leader in protective communications, today announced</div></div>
    <div><div>${longDate} at 8:00 AM</div><a href="/news/home/${stamp}000002/en/Perceptive-Fund"><h2>Perceptive Advisors Raises Over $1.9 Billion for Fifth Private Credit Fund</h2></a></div>
    <div><div>Jan 2, 2020 at 9:00 AM</div><a href="/news/home/20200102000003/en/Old-Raise-Seed"><h2>Old Wire Company Raises $5 Million Seed</h2></a></div></main>`,
  'www.businesswire.com/newsroom/industry/venture-capital': `<div>Jan 2, 2020 at 9:00 AM</div><a href="/news/home/20200102000003/en/Old-Raise-Seed"><h2>Old Wire Company Raises $5 Million Seed</h2></a>`,
  [decodeURI(EAGLE)]: `<h1>Eagle Wireless Raises $25 Million Series A</h1><p>${longDate} 9:51 AM Eastern Standard Time</p><p>CLEVELAND--(<a href="https://www.businesswire.com">BUSINESS WIRE</a>)--Eagle Wireless, a maker of cellular modules, today announced a $25 million Series A round led by Ohio Test Fund, with participation from Hidden Capital.</p><p>The company will use the funding to hire engineers and to expand production capacity at its new factory in Solon.</p><p>About Eagle Wireless</p><p>Eagle Wireless designs and manufactures cellular modules in the United States.</p>`,
  // Tech.eu: its news sitemap, with one raise and one round-up
  'tech.eu/sitemap/news.xml': `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:n="http://www.google.com/schemas/sitemap-news/0.9">
    <url><loc>https://tech.eu/news/kintai//</loc><n:news><n:publication><n:name>Tech.eu</n:name></n:publication><n:publication_date>${today}T08:00:00+00:00</n:publication_date><n:title>Kintai bags €250M Series C to staff Europe&apos;s hospitals</n:title><n:keywords><![CDATA[ funding, Kintai ]]></n:keywords></n:news></url>
    <url><loc>https://tech.eu/news/recap//</loc><n:news><n:publication_date>${today}T08:00:00+00:00</n:publication_date><n:title>European tech weekly recap: Over €348.5M invested across 20+ deals</n:title></n:news></url></urlset>`,
  'tech.eu/news/kintai/': `<h1>Kintai bags €250M Series C to staff Europe's hospitals</h1><p>Berlin-based Kintai has raised €250 million in a Series C round led by Test Growth Partners, the company said, to help hospitals plan shifts across Europe.</p>`,
  // YourStory: a feed that carries the whole article
  'yourstory.com/feed': `<?xml version="1.0"?><rss version="2.0" xmlns:content="http://purl.org/rss/1.0/modules/content/"><channel><title>YourStory</title><item><title><![CDATA[Spacetech startup SatTest raises Rs 60 Cr from Antariksh Test Fund ]]></title><link>https://yourstory.com/2026/12/sattest</link><pubDate>${new Date(today + 'T06:00:00Z').toUTCString()}</pubDate><description>x</description>
    <content:encoded><![CDATA[<p>SatTest has raised Rs 60 crore in a funding round led by Antariksh Test Fund.</p><p>${'The Bengaluru company makes satellite cameras and sells them to farms, insurers and governments. '.repeat(8)}</p>]]></content:encoded></item></channel></rss>`,
  // CodeRabbit's job board, found in the source of its careers page
  'www.coderabbit.ai/careers': '<h1>Careers</h1><script src="https://jobs.ashbyhq.com/coderabbit/embed"></script>',
  'api.ashbyhq.com/posting-api/job-board/coderabbit': JSON.stringify({ jobs: [['Senior Backend Engineer', 'Engineering'], ['Account Executive', 'Sales'], ['ML Engineer', 'Engineering']].map(([title, department]) => ({ title, department, location: 'San Francisco', publishedAt: `${today}T00:00:00.000+00:00`, isListed: true })) }),
  'www.ecb.europa.eu/stats/eurofxref/eurofxref-daily.xml': `<Cube><Cube time='${today}'><Cube currency='USD' rate='1.0711'/><Cube currency='INR' rate='98.1'/></Cube></Cube>`,
});
const FEED = '<?xml version="1.0"?><rss version="2.0"><channel><title>x</title><item><title>Nothing here</title><link>https://e.com/</link></item></channel></rss>';
const filings = readdirSync(join(here, 'filings'));
let server, base, visited = [];

before(async () => {
  server = createServer((request, response) => {
    const send = (status, body = '', type = 'text/html') => { response.writeHead(status, { 'content-type': type }); response.end(request.method === 'HEAD' ? undefined : body); };
    const path = decodeURI(request.url);
    if (path.startsWith('/Archives') || path.startsWith('/files')) {
      if (path.endsWith('/index.json')) return send(200, JSON.stringify({ directory: { item: [{ name: `master.${today.replaceAll('-', '')}.idx` }] } }));
      if (path.endsWith('.idx')) return send(200, 'CIK|Company Name|Form Type|Date Filed|File Name\n' + filings.map((f) => `${Number(f.slice(0, 10))}|X|D|${today.replaceAll('-', '')}|edgar/data/1/${f.slice(0, 10)}-${f.slice(10, 12)}-${f.slice(12, 18)}.txt`).join('\n'));
      if (path.includes('company_tickers')) return send(200, '{"0":{"cik_str":320193}}');
      return send(200, aged(readFileSync(join(here, 'filings', `${path.split('/').at(-2)}.xml`), 'utf8'), today));
    }
    if (path.startsWith('/submissions/')) return send(200, JSON.stringify({ name: 'X', tickers: [], formerNames: [{ name: 'Old Name Inc' }], filings: { recent: { form: ['D', 'D/A', '10-K'], filingDate: ['2024-05-01', '2024-06-01', '2023-01-01'], accessionNumber: ['0000000001-24-000001', 'b', 'c'] }, files: [] } }));
    const address = path.slice(1).split('?')[0], host = address.split('/')[0];
    visited.push([request.method, address, request.headers['user-agent']]);
    if (request.method === 'HEAD') return send(Object.keys(INTERNET).some((key) => key.startsWith(host + '/')) ? 200 : 410);
    if (host === 'techcrunch.com') return send(403);
    if (address in INTERNET) return send(200, INTERNET[address]);
    return /RssFeed|\/feed/.test(address) ? send(200, FEED, 'application/rss+xml') : send(404);
  });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => server.close());

/** Reads a tab of the finished .xlsx back, without any library. */
function readTab(file, name) {
  const data = readFileSync(file), files = {};
  for (let at = 0; data.readUInt32LE(at) === 0x04034b50; ) {
    const size = data.readUInt32LE(at + 18), label = data.readUInt16LE(at + 26);
    files[data.toString('utf8', at + 30, at + 30 + label)] = inflateRawSync(data.subarray(at + 30 + label, at + 30 + label + size)).toString();
    at += 30 + label + size;
  }
  const number = [...files['xl/workbook.xml'].matchAll(/<sheet name="([^"]+)"/g)].findIndex((m) => m[1] === name) + 1;
  const rows = [...files[`xl/worksheets/sheet${number}.xml`].matchAll(/<row [^>]*>(.*?)<\/row>/g)].map(([, row]) => Object.fromEntries([...row.matchAll(/<c r="([A-Z]+)\d+"[^>]*>(?:<is><t[^>]*>(.*?)<\/t><\/is>|<v>(.*?)<\/v>)<\/c>/gs)].map((m) => [m[1], m[2] ?? Number(m[3])])));
  return rows.slice(1).map((row) => Object.fromEntries(Object.entries(rows[0]).map(([letter, title]) => [title, row[letter] ?? ''])));
}

test('joins filings, announcements, websites and investors in one file', async () => {
  const home = mkdtempSync(join(tmpdir(), 'web-')), own = mkdtempSync(join(tmpdir(), 'own-'));
  mkdirSync(join(own, 'db'));
  const keep = (name, value) => writeFileSync(join(own, 'db', `${name}.json`), JSON.stringify(value));
  keep('firms', [{ id: 'nina.example', name: 'Nina Capital', website: 'https://nina.example/', linkedin: 'https://www.linkedin.com/company/nina/' }]);
  // Already in the main sheet, announced three weeks before its filing and never in today's news.
  keep('raises', [{ id: 'm1', origin: 'sheet', name: 'Substrate Biotechnologies', website: '', round: 'Series A', amount: '$38.4M', investors: ['Test Growth Partners'], hq: 'London, United Kingdom', date: new Date(Date.parse(today) - 21 * 86_400_000).toISOString().slice(0, 10), press: 'https://news.example/substrate', status: 'Announced', decision: 'yes' }]);
  const out = await new Promise((done) => execFile(process.execPath, [join(here, '..', 'src', 'scrape.js'), '1', '--publish'], { env: { ...process.env, GITHUB_ACTIONS: '', SEC_BASE: base, WEB_BASE: base, SCRAPER_HOME: home, PRIVATE_DIR: own, SEC_CONTACT: 'Tester secret@example.com', WAIT_SCALE: '0' } }, (error, a, b) => done(a + b)));
  assert.match(out, /9 read \+ 0 failed/, out);
  const file = join(home, 'output', `funding-${today}.xlsx`), funding = readTab(file, 'Funding');

  const rabbit = funding.find((row) => row.startup_name === 'CodeRabbit');
  assert.equal(rabbit.status, 'Confirmed', out + JSON.stringify([rabbit, readTab(file, 'Left out news')], null, 1));
  assert.deepEqual([rabbit.ID, rabbit.funding_round, rabbit.funding_amount, rabbit.amount_filed_usd, rabbit.lead_investor, rabbit.investors, rabbit.founded_year, rabbit.careers_url, rabbit.startup_linkedin_url, rabbit.announcement_date],
    ['coderabbit.ai', 'Series D', '$53M', 53269947, 'Test Growth Partners', 'Test Growth Partners, Hidden Capital, Listed Ventures', 2023, 'https://www.coderabbit.ai/careers', 'https://www.linkedin.com/company/coderabbitai/', today]);
  const quantivly = funding.find((row) => row.startup_name === 'Quantivly');
  assert.deepEqual([quantivly.status, quantivly.headquarters, quantivly.source_count, quantivly.sources, quantivly.filing_url], ['Announced', 'Somerville, Massachusetts, United States', 1, 'PR Newswire, VC News Daily (copy)', '']);
  assert.equal(funding.filter((row) => row.status === 'Filed').length, 4);
  assert.ok(!funding.some((row) => /Banner|Old|Genasys|Perceptive|recap/i.test(row.startup_name)));

  // The new sources
  const eagle = funding.find((row) => row.startup_name === 'Eagle Wireless'), kintai = funding.find((row) => row.startup_name === 'Kintai'), sattest = funding.find((row) => row.startup_name === 'SatTest');
  assert.deepEqual([eagle?.sources, eagle?.funding_round, eagle?.funding_amount, eagle?.investors, eagle?.announcement_date], ['Business Wire', 'Series A', '$25M', 'Ohio Test Fund, Hidden Capital', today], out);
  assert.match(eagle.plans, /^Hiring: The company will use the funding to hire engineers.*Production: /);
  assert.deepEqual([kintai?.sources, kintai?.funding_round, kintai?.funding_amount, kintai?.lead_investor], ['Tech.eu', 'Series C', '€250M', 'Test Growth Partners'], out);
  assert.deepEqual([sattest?.sources, sattest?.funding_amount, sattest?.investors], ['YourStory', 'INR600M', 'Antariksh Test Fund'], out);
  assert.ok(!visited.some(([, address]) => address === 'yourstory.com/2026/12/sattest'), 'an article that came with the feed is not read again');

  // The new evidence: open jobs, SEC history, and a raise already in the main sheet
  assert.deepEqual([rabbit.open_jobs, rabbit.jobs_url, rabbit.earlier_sec_raises, rabbit.former_names], [3, 'https://jobs.ashbyhq.com/coderabbit', 1, 'Old Name Inc']);
  const substrate = funding.find((row) => row.startup_name === 'Substrate Biotechnologies');
  assert.deepEqual([substrate?.status, substrate?.in_your_sheet, substrate?.funding_round, substrate?.amount_filed_usd], ['Confirmed', 'Yes', 'Series A', 38414214], out);

  const together = readTab(file, 'Funding + investors');
  const lead = together.find((row) => row.investor === 'Test Growth Partners');
  assert.deepEqual([lead.role, lead.investor_website, lead.investor_site_names_startup, lead.your_list], ['Lead', 'https://testgrowthpartners.com/', 'https://testgrowthpartners.com/portfolio', 'New: not in your list']);
  const nina = together.find((row) => row.investor === 'Nina Capital');
  assert.deepEqual([nina.your_list, nina.investor_website], ['In your list', 'https://nina.example/']);
  assert.ok(!together.some((row) => row.investor === 'Nobody Capital'), 'quotations are not evidence');

  assert.ok(!visited.some(([, address, agent]) => address === 'hiddencapital.com/' && agent.includes('FiledFirst')), 'robots.txt is obeyed');
  assert.ok(!visited.some(([, , agent]) => /secret@example/.test(agent)), 'your email goes only to the SEC');
  assert.match(out, /PROBLEM: TechCrunch could not be read/);
  const saved = readFileSync(join(home, 'store', 'filings.jsonl'), 'utf8').trim().split('\n').map((line) => JSON.parse(line)).find((r) => r.name.startsWith('CodeRabbit'));
  assert.deepEqual([saved.round, saved.website, saved.looked], ['Series D', 'https://www.coderabbit.ai/', today]);
  assert.ok(saved.about && Array.isArray(saved.markets), JSON.stringify(saved));

  // What the online panel receives: locked with the key in the repository, so nothing can be read here
  if (existsSync(join(here, '..', 'panel-key.json'))) {
    const [locked] = readdirSync(join(home, 'store', 'panel')), box = readFileSync(join(home, 'store', 'panel', locked), 'utf8');
    assert.deepEqual(Object.keys(JSON.parse(box)), ['version', 'key', 'iv', 'data']);
    assert.ok(!/CodeRabbit|Ada Example/.test(box));
  }

  // What the admin panel receives
  const [box] = readdirSync(join(own, 'inbox')), left = JSON.parse(readFileSync(join(own, 'inbox', box), 'utf8'));
  assert.equal(left.rates.USD, 1.0711);
  assert.deepEqual([left.from, left.to, left.missed], [today, today, []]);
  assert.equal(left.raises.find((r) => r.name === 'Substrate Biotechnologies').inSheet, 'm1');
  assert.deepEqual(left.raises.find((r) => r.name === 'CodeRabbit').jobs.teams, [['Engineering', 2], ['Sales', 1]]);
  assert.ok(!JSON.stringify(left).includes('secret@example'));
  try { execFileSync('python3', ['-c', `import openpyxl;openpyxl.load_workbook(${JSON.stringify(file)})`], { stdio: 'pipe' }); } catch (error) { if (!/No module|ENOENT|not found/.test(String(error.stderr ?? error))) throw error; }
});

test('the panel starts the scraper and takes in what it finds', async () => {
  const own = mkdtempSync(join(tmpdir(), 'own-')), kept = { ...process.env };
  Object.assign(process.env, { SEC_BASE: base, WEB_BASE: base, SCRAPER_HOME: mkdtempSync(join(tmpdir(), 'web-')), WAIT_SCALE: '0' });
  delete process.env.SEC_CONTACT;
  const port = 45_190, panel = createPanel({ folder: own, port, log: () => {} });
  await new Promise((ready) => panel.server.listen(port, '127.0.0.1', ready));
  const call = async (path, body) => (await fetch(`http://127.0.0.1:${port}/api/${path}`, { method: body ? 'POST' : 'GET', headers: { 'X-Panel': '1' }, body: body && JSON.stringify(body) })).json();
  try {
    await call('settings', { name: 'Tester', email: 'secret@example.com' });
    assert.deepEqual(await call('run', { days: 1 }), { ok: true });
    assert.match((await call('run', { days: 1 })).error, /already running/);
    let run;
    for (let i = 0; i < 300 && (run = await call('run')).running; i++) await new Promise((next) => setTimeout(next, 100));
    assert.ok(run.change?.added > 5, run.lines.join('\n'));
    assert.ok(run.runs[0].sources.some((s) => s.source === 'TechCrunch' && /403|refus/i.test(s.problem)), JSON.stringify(run.runs[0].sources));
    const { items } = await call('raises?view=approve');
    assert.ok(items.some((r) => r.name === 'CodeRabbit' && r.status === 'Confirmed'));
    const { evidence, score } = await call(`raise?id=${items.find((r) => r.name === 'CodeRabbit').id}`);
    assert.ok(score > 60 && evidence.some((e) => e.column === 'funding_round' && /Series D/.test(e.text) && e.url.startsWith('http')));
    assert.ok(!run.lines.join().includes('secret@example'));
  } finally {
    panel.server.close();
    for (const key of Object.keys(process.env)) if (!(key in kept)) delete process.env[key];
    Object.assign(process.env, kept);
  }
});

// More guides. Numbers come from store/insights.json, so they stay the same as on the pages they link to.
import { brand, day, esc, list, num, usd } from './parts.js';
import { marketName, slugOf } from './words.js';

const SEC_RULE = 'https://www.sec.gov/resources-small-businesses/exempt-offerings/filing-form-d-notice', SEC_SEARCH = 'https://www.sec.gov/edgar/search/', published = '2026-12-31';
const WHAT = { 'Pre-Seed': 'A first version and the first users', Seed: 'Find out what customers will pay for', 'Series A': 'Turn something that sells into a repeatable business', 'Series B': 'Grow the team and reach more customers', 'Series C': 'Enter new markets or buy other companies', 'Series D': 'Keep growing, often before a sale or a stock market listing' };
const table = (heads, rows, label) => `<div class="sheet cardsy" tabindex="0" role="region" aria-label="${label}"><table><thead><tr>${heads.map((h) => `<th scope="col">${h}</th>`).join('')}</tr></thead><tbody>${rows.map(([first, ...rest]) => `<tr><th scope="row">${first}</th>${rest.map((x, i) => `<td data-l="${heads[i + 1]}">${x}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;

export const MORE_GUIDES = [
  {
    slug: 'startup-funding-rounds-explained', group: 'read', published, name: 'Startup funding rounds explained', title: 'Startup funding rounds explained, with 2026 sizes',
    description: 'What Pre-Seed, Seed and Series A to D mean, what the money is usually for, and how big each round was in 2026.',
    faq: [['Is there an official definition of a Series A?', 'No. The names are a habit, not a rule, and companies choose their own. The same amount can be a big seed for one company and a Series A for another.'], ['Do all startups go through every round?', 'No. Some skip rounds, some stop because they earn enough, and some sell the company earlier.'], ['Why do we use the middle and not the average?', 'A few very large rounds pull the average up. Half of all rounds are smaller than the middle one, and half are bigger.']],
    body: (ctx, d) => `<p class="lead">A round is one period in which a startup sells shares to investors. The names tell you roughly how far the company has come. They don't tell you exactly how much it raised.</p>
<h2>The rounds at a glance</h2>
${table(['Round', 'What the money is usually for', `Middle in ${d.to.slice(0, 4)}`, 'Half are between'], d.rounds.map((r) => [`<a href="${ctx.to(`rounds/${r.slug}`)}">${esc(r.name)}</a>`, WHAT[r.name] ?? '', `<b>${usd(r.median)}</b>`, `${usd(r.low)} and ${usd(r.high)}`]), 'Funding rounds')}
<p class="note">Sizes come from ${num(d.all.stated)} raises with a stated amount, announced ${day(d.from)} to ${day(d.to)}. <a href="${ctx.to('about#numbers')}">How we count</a></p>
<h2>Four things the name doesn't tell you</h2>
<ul class="plain"><li><b>The market.</b> A biotech Series A pays for years of research, so it is often much larger than a software one. <a href="${ctx.to('markets')}">Compare markets</a></li><li><b>The place.</b> The same round can be a different size in another country. <a href="${ctx.to('places')}">Compare places</a></li><li><b>If the round is finished.</b> Many rounds are filled over months.</li><li><b>If it is shares.</b> Some announcements add a loan to the total.</li></ul>
<h2>Names between the names</h2>
<p>"Seed+" or "Seed extension" means more money on top of an earlier round. "Bridge" is money to reach the next round. "Growth" is a late round without a letter. SEC filings don't use any of these names, so on this website a round shows only when the company announced it.</p>
<h2>Use it</h2><p>Enter your own amount in the <a href="${ctx.to('round-size-checker')}">round size checker</a> to see where it stands in your market.</p>`,
  },
  {
    slug: 'how-big-should-a-seed-round-be', group: 'read', published, name: 'How big is a seed round?', title: 'How big is a seed round in 2026? Sizes by market',
    description: 'The middle seed round of 2026, the usual range, and how it changes from one market to another. With three questions to ask before you choose your own number.',
    faq: [['Is a bigger seed round better?', 'Not always. More money usually means selling more of the company, and a higher bar for the next round.'], ['Should I ask for the middle amount in my market?', 'Use it to check your number, not to choose it. Your number should come from what you need to do before the next round.']],
    body: (ctx, d) => {
      const seed = d.rounds.find((r) => r.name === 'Seed'), a = d.rounds.find((r) => r.name === 'Series A'), rows = d.markets.map((m) => ({ m, s: m.rounds.find((r) => r.name === 'Seed') })).filter((x) => x.s?.median && x.s.stated >= 40).sort((x, y) => y.s.median - x.s.median), some = rows.length > 12 ? [...rows.slice(0, 6), ...rows.slice(-6)] : rows;
      return `<p class="lead">The middle seed round of ${d.to.slice(0, 4)} was <b>${usd(seed.median)}</b>. Half of all seed rounds were between ${usd(seed.low)} and ${usd(seed.high)}.</p>
<h2>It depends on the market</h2>
<p>These are the markets with the largest and the smallest middle seed round, among those with at least 40 seed rounds that gave an amount.</p>
${table(['Market', 'Middle seed', 'Half are between', 'Seed rounds'], some.map(({ m, s }) => [`<a href="${ctx.to(`markets/${slugOf(marketName(m.name))}`)}">${esc(marketName(m.name))}</a>`, `<b>${usd(s.median)}</b>`, s.low ? `${usd(s.low)} and ${usd(s.high)}` : 'Too few', num(s.count)]), 'Seed round sizes by market')}
<h2>Three questions before you choose a number</h2>
<ol><li><b>What must be true before the next round?</b> Write down two or three results, such as a number of paying customers.</li><li><b>What does it cost to get there?</b> Count people first. Salaries are the largest cost for most startups. Then add some months, because things take longer than planned.</li><li><b>Is the result in the usual range?</b> If it is far outside, be ready to explain why.</li></ol>
<h2>What comes next</h2>
<p>The middle Series A was ${usd(a.median)}, about ${Number((a.median / seed.median).toFixed(1))} times the middle seed round. <a href="${ctx.to('rounds/series-a')}">See Series A sizes</a>, or put your own amount in the <a href="${ctx.to('round-size-checker')}">round size checker</a>.</p>
<p class="note">These numbers describe rounds that were announced. Small rounds are announced less often, so the real middle can be lower. This is not financial advice.</p>`;
    },
  },
  {
    slug: 'form-d-or-press-release', group: 'read', published, name: 'Form D or press release: which amount is right?', title: 'Form D or press release: which funding amount is right?',
    description: 'A startup says $50M in the news and $42M in its SEC filing. Five normal reasons for the difference, and which number to use.',
    faq: [['Is a company lying when the two amounts are different?', 'Usually not. The filing and the announcement answer different questions, and they are written on different days.'], ['Which date is the date of the raise?', 'The filing gives the date of the first sale. The announcement gives the day the company chose to talk about it. Say which one you use.']],
    body: (ctx, d, records) => {
      const r = records.find((x) => x.announcement && x.announcedOn);
      return `<p class="lead">The filing says what the company had sold on the day it filed. The press release says what the company wants you to know. Both can be right.</p>
<h2>Five normal reasons for a difference</h2>
<ol><li><b>The round was not full yet.</b> A company files after the first investor commits. Money that arrives later is not in the first filing.</li><li><b>Investors outside the US.</b> Some shares can be sold under other rules and don't have to be on Form D.</li><li><b>Loans.</b> An announcement can add a credit line to the shares it sold.</li><li><b>Old money.</b> A filing can include earlier loans that turned into shares, so it can be higher than the news.</li><li><b>Two rounds in one sentence.</b> "We have raised $60M" can mean all rounds together.</li></ol>
${r ? `<h2>An example</h2><p>${esc(brand(r.name))} told the SEC that it had raised ${usd(r.raised)}. It also <a href="${esc(r.announcement)}" rel="noopener">announced a raise</a> on ${day(r.announcedOn)}. <a href="${ctx.to(`raises/${r.slug}`)}">See both on one page</a>.</p>` : ''}
<h2>Which number to use</h2>
${table(['If you need', 'Use'], [['Money that was committed by a certain day', '"Total amount sold" in the filing'], ['The size of the whole round', 'The announcement'], ['The name of the round and the investors', 'The announcement. A filing doesn\'t give them'], ['The date of the first investment', '"Date of first sale" in the filing']], 'Which number to use')}
<h2>Compare them yourself</h2>
<p>Open the company in the <a href="${SEC_SEARCH}">SEC's search</a>, choose form type D, and look for a later D/A. That is an update, and its amount replaces the earlier one. Don't add the two together. New to these filings? <a href="${ctx.to('guides/what-is-sec-form-d')}">Read one in two minutes</a>.</p>`;
    },
  },
  {
    slug: 'how-to-check-if-a-startup-raised-money', group: 'find', published, name: 'How to check if a startup really raised money', title: 'How to check if a startup really raised money: 5 steps',
    description: 'Before you quote a raise, join a startup or sell to it, check the money. Five free steps, from the SEC filing to the investor\'s own website.',
    faq: [['What if there is no SEC filing?', 'That doesn\'t prove that there was no raise. The company may be outside the US, may have used other rules, or may be late.'], ['Can a filing be wrong?', 'Yes. The SEC doesn\'t check the amounts before they appear. A filing is the company\'s own statement, and a false one has legal consequences.']],
    body: (ctx) => `<p class="lead">News about a raise is copied from site to site, and mistakes are copied with it. These five steps take about ten minutes and cost nothing.</p>
<h2>Five steps</h2>
<ol><li><b>Find the first source.</b> Follow the links back to the company's own announcement. If every article links to another article, be careful.</li><li><b>Look for a Form D.</b> Search the legal name in the <a href="${SEC_SEARCH}">SEC's search</a>. It is often at the bottom of the company's terms or privacy page.</li><li><b>Ask the investor's website.</b> Investors usually list the companies they back. A new one can take weeks to appear.</li><li><b>Check that it is the same company.</b> Compare the city, the website and the people. Many startups share a name.</li><li><b>Check the date.</b> Old raises are often shared again as if they were new.</li></ol>
<h2>How sure can you be?</h2>
${table(['What you found', 'What it means'], [['A filing and an announcement that agree', 'As sure as you can be from outside'], ['A filing only', 'The company told the SEC, and it may not be public yet'], ['An announcement by the company only', 'Probably true. The amount may include loans or earlier rounds'], ['An article without a source', 'A rumor, until you find more']], 'How sure can you be?')}
<p>On this website every new raise links to its filing, and shows whether we found an announcement. <a href="${ctx.to('raises')}">See the newest</a>, or read <a href="${ctx.to('about')}">how we check</a>.</p>
<h2>If you only found a filing</h2>
<p>Treat it as public but quiet. You may read it and use it. When you write to the company, don't congratulate the team, because they may not have been told. <a href="${ctx.to('guides/how-to-contact-a-startup-that-just-raised')}">How to write to them</a></p>`,
  },
  {
    slug: 'how-recruiters-find-startups-that-will-hire', group: 'find', published, name: 'How recruiters find startups that will hire', title: 'How recruiters find startups before the job ads appear',
    description: 'A weekly routine for recruiters: which raises to look at, how to tell if a startup will hire, and what to say when it hasn\'t announced anything.',
    faq: [['How soon after a raise do startups hire?', 'It differs. Some have open jobs on the day of the filing, and others plan for months. That is why you should look at the jobs page, not only at the money.'], ['Is it legal to use SEC filings for this?', 'Form D filings are public, and anyone may read them. Privacy and marketing laws still apply to how you contact people, and they differ by country.']],
    body: (ctx, d, records) => {
      const pick = records.filter((r) => !r.announcement && r.website && r.about).sort((x, y) => y.raised - x.raised).slice(0, 3);
      return `<p class="lead">When a job ad is online, many recruiters write in the same week. A raise is an earlier sign. It doesn't prove that a company will hire, but it tells you where to look.</p>
<h2>A routine for one hour a week</h2>
<ol><li><b>Take the raises of the last seven days.</b> <a href="${ctx.to('this-week')}">Funded this week</a> has them in one page.</li><li><b>Keep the ones you can serve.</b> Choose by market and place. A specialist for hardware engineers can skip the software companies.</li><li><b>Open each jobs page.</b> Note the roles, and how long they have been open.</li><li><b>Pick five companies.</b> Five good messages are better than fifty copies.</li><li><b>Write the same day.</b> Offer one person or one fact about the market, and ask one question.</li></ol>
<h2>Signs that a startup will hire soon</h2>
<ul class="plain"><li>The jobs page has more than one role in the same team.</li><li>The raise is much larger than the last one.</li><li>There is a new head of a team. New leaders often build their own.</li><li>The company says what the money is for, and it is people.</li></ul>
<h2>Signs that it won't</h2>
<ul class="plain"><li>The filing is an update to an older one, not new money.</li><li>The money is a loan, or old loans that turned into shares.</li><li>The company says that it will buy equipment or pay for a study.</li></ul>
${pick.length ? `<h2>Three to start with</h2><p>From the newest filings, with no announcement found: ${list(pick.map((r) => `<a href="${ctx.to(`raises/${r.slug}`)}">${esc(brand(r.name))}</a> (${usd(r.raised)})`))}.</p>` : ''}
<p>Remember that the raise may still be a secret inside the company. <a href="${ctx.to('for/recruiters')}">See more startups for recruiters</a>, or copy a <a href="${ctx.to('guides/how-to-contact-a-startup-that-just-raised')}">message template</a>.</p>`;
    },
  },
  {
    slug: 'how-to-find-investors-for-your-startup', group: 'act', published, name: 'How to find investors for your startup', title: 'How to find investors who fund startups like yours',
    description: 'Look at what investors did this year, not at what their websites say. Five steps to a list of 20 firms worth writing to.',
    faq: [['How many investors should I write to?', 'Start with about 20 that fit well. Learn from their answers, change your message, and then write to the next 20.'], ['Do I need an introduction?', 'It helps. The best one comes from a founder the investor already backs. A short, specific message can also work.']],
    body: (ctx, d) => {
      const busy = [...d.investors].sort((x, y) => y.last90 - x.last90).slice(0, 5);
      return `<p class="lead">Almost every investor's website says that it backs great founders early. Its deals tell you more: which market, which round, which country, and how lately.</p>
<h2>Five steps to a good list</h2>
<ol><li><b>Find ten startups like yours that raised this year.</b> Same market, same round, and close to your country. <a href="${ctx.to('markets')}">Start with your market</a>.</li><li><b>Write down who invested.</b> A firm that appears twice belongs at the top.</li><li><b>Check that it is investing now.</b> Look at the last 90 days. <a href="${ctx.to('investors')}">Our list of ${d.investors.length} investors</a> shows who sped up and who slowed down.</li><li><b>Remove the ones that back your competitor.</b> Most investors avoid funding two companies that do the same.</li><li><b>Check the size.</b> A firm that usually joins large rounds rarely joins a small one.</li></ol>
<h2>Who has been busy lately</h2>
<p>These five took part in the most raises in the 90 days to ${day(d.to)}: ${list(busy.map((i) => `${ctx.investor(i.url) ? `<a href="${ctx.to(ctx.investor(i.url))}">${esc(i.name)}</a>` : esc(i.name)} (${num(i.last90)})`))}. Busy doesn't mean right for you. A smaller firm that knows your market can be a better fit.</p>
<h2>What to put in the list</h2>
${table(['Column', 'Why'], [['Firm', 'One row for each'], ['A deal like yours', 'It gives you the first sentence of your message'], ['Date of its last deal', 'It shows that the firm is active'], ['Who could introduce you', 'Often a founder it already backs'], ['What it answered', 'You will see a pattern after ten answers']], 'Columns for your list')}
<h2>A faster way</h2>
<p><a href="${esc(ctx.tag('https://vclistnetwork.com/find-my-investors/', 'guide'))}">Find my investors</a> on VCListNetwork does the first three steps: choose your market, round and country, and it shows up to ten firms with the deals behind them. It is free and has the same maker as this website.</p>`;
    },
  },
];

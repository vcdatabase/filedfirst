import { MORE_GUIDES } from './more-guides.js';
// Pricing, how we check, privacy, terms and the guides.
import { trail } from './insight-pages.js';
import { brand, crumbs, day, esc, faq, faqData, num, offer, signup, usd } from './parts.js';

const why = (r) => [r.firstSale && `First money came in on ${day(r.firstSale).replace(/, \d{4}$/, '')}.`, Number(r.offered) > r.raised * 1.02 && `Still raising: ${usd(r.offered - r.raised)} is open.`, 'No announcement found.'].filter(Boolean).join(' ');

export function pricing(ctx, d, records) {
  const c = ctx.config, best = records.filter((r) => !r.announcement && r.about).sort((a, b) => b.raised - a.raised).slice(0, 3), button = (url, market) => (url ? `<a class="button" href="${esc(ctx.tag(url, 'pricing'))}">Subscribe</a>` : `<a class="button" href="${esc(ctx.sample(market))}">Ask for a free list</a>`);
  const items = [
    ['What is in the free list?', 'One weekly list for the market you choose, in the same form as the subscription. I make it for you and send it by email.'],
    ['How many raises will I get?', 'It depends on the market. AI has many each week, and a small market may have one or two. Many filings don\'t say the market, so we work it out from the company\'s website when we can. The free list shows you what to expect.'],
    ['How do I pay?', 'After you have seen a free list, I send you a payment link. You pay by card each month through Gumroad, and you can cancel there at any time.'],
    ['How new are the raises?', 'New filings and announcements are read every night. A filing can appear up to 15 days after the first money came in, and some companies file later.'],
    ['Do you give founders\' email addresses?', 'No. You get the company, its website, what it does and the reason to write now. We don\'t collect people\'s contact details.'],
    ['Which countries do you cover?', 'SEC filings cover companies that raise money under US rules, including foreign companies with US investors. For other countries we use announcements.'],
  ];
  return {
    title: `Pricing: weekly subscription or full list | ${c.name}`, description: `The website is free. Buy ${num(d.all.count)} funding records from 2026 once for ${c.datasetPrice}, or get the new raises in your market every Monday for ${c.weeklyPrice}. The first weekly list is free.`,
    data: [trail(ctx, [['Home', ''], ['Pricing', 'pricing']]), faqData(items)],
    body: `${crumbs(ctx, [['Home', ''], ['Pricing']])}
<h1>New raises every week, or the full list once</h1>
<p class="lead">Looking through this website is free. Pay if you want the raises in your market sent to you, or the data in a file.</p>
<section aria-labelledby="sub"><h2 id="sub">Subscription</h2><p class="note">For people who write to startups every week.</p>
<div class="plans">
<section><h3>Website</h3><p class="price">Free</p><ul class="yes"><li>New filings, with a link to each one</li><li>Round sizes, markets, places and investors</li><li>A summary of new raises by email</li></ul><p><a class="button quiet" href="${ctx.to('raises')}">See new raises</a></p></section>
<section class="main"><h3>One market</h3><p class="price">${esc(c.weeklyPrice)}</p><ul class="yes"><li>Every Monday: the filings and announcements we found in your market in the last week</li><li>By email, and as a spreadsheet</li><li>What each company does, its place, the amount and the dates</li><li>Website, open jobs and earlier SEC filings, when we find them</li></ul><p>${button(c.weeklyUrl, '')}</p></section>
<section><h3>Up to five markets</h3><p class="price">${esc(c.teamPrice)}</p><ul class="yes"><li>Everything in "One market", for up to five markets</li><li>You may share the lists inside your company</li></ul><p>${button(c.teamUrl, 'up to five')}</p></section>
</div>
<p class="note">Not included: names, email addresses or phone numbers of people. We don't promise a number of raises, because some weeks are short.</p></section>
<section aria-labelledby="once"><h2 id="once">Full list, one payment</h2><p class="note">For research, or one big round of outreach.</p>
<div class="plans">
<section><h3>Startups that raised in ${d.to.slice(0, 4)}</h3><p class="price">${esc(c.datasetPrice)}</p><ul class="yes"><li>${num(d.all.count)} funding records, ${day(d.from).replace(/, \d{4}$/, '')} to ${day(d.to)}</li><li>Company, website, round, amount, investors, market and headquarters, where known</li><li>CSV and Excel</li></ul><p><a class="button" href="${esc(ctx.tag(c.datasetUrl, 'pricing'))}">Get the startup list</a></p></section>
<section><h3>Startups and investors</h3><p class="price">${esc(c.bundlePrice)}</p><ul class="yes"><li>The same startup list</li><li>The VCListNetwork database of ${num(c.bundleFirms)} investment firms: stages, sectors, offices and ${d.to.slice(0, 4)} deals, where known</li><li>CSV and Excel</li></ul><p><a class="button quiet" href="${esc(ctx.tag(c.bundleUrl, 'pricing'))}">Get both lists</a></p></section>
</div>
<p class="note">Both come from announcements. The new SEC filings on this website and weekly lists are not included.</p></section>
<section aria-labelledby="which"><h2 id="which">Compare them</h2><div class="sheet"><table class="versus"><thead><tr><th scope="col"></th><th scope="col">Website</th><th scope="col">Full list</th><th scope="col">Subscription</th></tr></thead><tbody>${[['Price', 'Free', `${c.datasetPrice} or ${c.bundlePrice}, once`, `${c.weeklyPrice} or ${c.teamPrice}`], ['What it covers', 'The last 30 days, all markets', `${d.to.slice(0, 4)} up to ${day(d.to)}`, 'The last 7 days, your markets'], ['SEC filings', 'Yes', 'No', 'Yes'], ['Announced raises', 'About a month', 'Yes', 'The last 7 days'], ['Spreadsheet', 'No', 'Yes', 'Yes'], ['How you get it', 'On this website', 'Download', 'Email']].map(([label, ...cells]) => `<tr><th scope="row">${label}</th>${cells.map((x) => `<td>${esc(x)}</td>`).join('')}</tr>`).join('')}</tbody></table></div></section>
${best.length ? `<section aria-labelledby="sample"><h2 id="sample">What a list looks like</h2><p>Three real raises from our newest filings:</p><div class="sheet"><table class="cardsy"><thead><tr><th scope="col">Company</th><th scope="col" class="n">Raised</th><th scope="col">Why now</th><th scope="col">Proof</th></tr></thead><tbody>${best.map((r) => `<tr><th scope="row"><a href="${ctx.to(`raises/${r.slug}`)}">${esc(brand(r.name))}</a><span>${esc(r.about)}</span></th><td class="n" data-l="Raised"><b>${usd(r.raised)}</b></td><td data-l="Why now">${why(r)}</td><td data-l="Proof"><a href="${esc(r.url)}">Filing</a></td></tr>`).join('')}</tbody></table></div></section>` : ''}
<section aria-labelledby="who"><h2 id="who">Who uses a list like this</h2><ul class="plain"><li><b>Sales teams</b> that sell to startups: software, payroll, insurance, offices.</li><li><b>Recruiters and agencies</b>, because new money often means new jobs.</li><li><b>Investors and scouts</b> who want to see rounds before they are announced.</li><li><b>Founders</b> who are raising, and want to know who backs companies like theirs.</li></ul></section>
${faq(items)}
<p>Questions? Write to <a href="mailto:${esc(c.email)}">${esc(c.email)}</a>. ${esc(c.owner)} answers.</p>`,
  };
}

export function about(ctx, d, coverage) {
  const c = ctx.config;
  return {
    title: `How we check | ${c.name}`, description: 'Where the raises come from, what we leave out, what the amounts mean, and how the round sizes are counted.',
    data: [trail(ctx, [['Home', ''], ['How we check', 'about']])],
    body: `${crumbs(ctx, [['Home', ''], ['How we check']])}
<article><h1>How we check</h1>
<p class="lead">Every raise here starts with a document you can open yourself.</p>
<h2>New raises</h2>
<p>A program reads the list of filings that the US Securities and Exchange Commission (SEC) publishes at the end of each working day, and opens every Form D in it. It leaves out investment funds, property, oil and gas, mergers, loans on their own, updates to older filings, companies on the stock market, and companies that haven't raised anything yet. Raises under $100,000 and unclear filings wait for a person to decide.</p>
<p>Then it looks for the company's website and for an announcement in the news and in press releases. The round and the investors are shown only when the announcement and the filing agree. The website is shown only when it is clearly the same company.</p>
<h2>What the amount means</h2>
<p>"Raised" is what the company told the SEC it had sold so far. It can be part of a larger round, and it can include older investments that were turned into shares. "Filed" is the day the filing appeared on the SEC's list, not the day the money arrived. The SEC doesn't check these filings before they appear.</p>
<h2>What "no announcement found" means</h2>
<p>We searched press releases, funding news sites and the records of ProjectStartups and found no announcement. We don't read every newspaper, so it doesn't mean that nobody has written about the raise. We repeat the search every day for a week after the filing. We can still miss one, and an announcement can come later.</p>
<h2 id="numbers">Round sizes, markets and investors</h2>
<p>These pages are counted from ${num(d.all.count)} raises announced from ${day(d.from)} to ${day(d.to)}, collected for <a href="${esc(ctx.tag('https://projectstartups.com/', 'about'))}">ProjectStartups</a>. ${num(d.all.stated)} of them gave an amount. Amounts in other currencies were changed to US dollars.</p>
<p>The list of announced raises and the newest deals of each investor come from ProjectStartups and <a href="${esc(ctx.tag('https://vclistnetwork.com/', 'about'))}">VCListNetwork</a>. They are updated after each monthly import. New filings are read every night.</p>
<p>We use the middle raise (the median) in place of an average, because a few very large rounds pull an average up. We show it only when at least eight raises gave an amount. "Usual range" leaves out the smallest and the largest quarter.</p>
<h2>What we can't tell you</h2>
<p>No list has every raise. Some startups never file, never announce, or do both late. Some companies here aren't startups in the usual sense. When something isn't stated, we leave it blank and don't guess.</p>
<h2 id="mistakes">Found a mistake?</h2>
<p>Write to <a href="mailto:${esc(c.email)}">${esc(c.email)}</a> with the company's name. If it is your company, you can also send your announcement.</p>
<h2>Who makes this</h2>
<p>I'm ${esc(c.owner)}, a solo founder in India. I also run <a href="${esc(ctx.tag('https://projectstartups.com/', 'about'))}">ProjectStartups</a> and <a href="${esc(ctx.tag('https://vclistnetwork.com/', 'about'))}">VCListNetwork</a>. You can find me on <a href="https://www.linkedin.com/in/projectstartups/">LinkedIn</a>.</p>
${coverage?.to ? `<p class="note">Newest filings read: ${day(coverage.to)}.</p>` : ''}</article>`,
  };
}

const HOSTS = {
  GitHub: '<p>GitHub hosts this site. Like any web host, it receives technical details such as your IP address. See <a href="https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement">GitHub\'s privacy statement</a>.</p>',
  Cloudflare: '<p>Cloudflare hosts this site. Like any web host, it receives technical details such as your IP address. See <a href="https://www.cloudflare.com/privacypolicy/">Cloudflare\'s privacy policy</a>.</p>',
};

export function privacy(ctx) {
  const c = ctx.config;
  return {
    title: `Privacy | ${c.name}`, description: 'What this site and its services record about you.',
    body: `${crumbs(ctx, [['Home', ''], ['Privacy']])}
<article><h1>Privacy</h1>
<p class="lead">This site has no accounts, no analytics, no ads and no cookies of its own.</p>
<p>I'm ${esc(c.owner)}, an independent publisher in India, and I run this site.</p>
<h2>Hosting</h2>${HOSTS[c.host]}
<h2>Search</h2><p>The search box works inside your browser. What you type isn't sent to anyone. If you use the filters on a list, they are added to the address of the page, so that you can share it.</p>
<h2>Saved raises</h2><p>The raises you save and the day of your last visit are kept in your own browser. They mark what is new for you, and they aren't sent to anyone. Clearing your browser's data removes them.</p>
<h2>Email updates</h2><p>If you sign up, the form sends your email address to <a href="https://kit.com/privacy">Kit</a>, a US company that stores the list and sends the emails for me. Kit also handles technical details such as your IP address, and records whether emails are opened and links are clicked. I use your address to send the updates you asked for. Every email has an unsubscribe link, and I don't sell or share the list.</p>
<h2>Emails to me</h2><p>If you write to me, I keep your message so that I can answer it. If you pay, Gumroad handles the payment and I never see your card number.</p>
<h2>Companies in the filings</h2><p>Company details come from public SEC filings and announcements. I leave out the names of the people in the filings.</p>
<h2>Your choices</h2><p>Write to <a href="mailto:${esc(c.email)}">${esc(c.email)}</a> to ask what I hold about you, or to have it corrected or deleted.</p>
<p class="note">Last changed ${day(c.published)}.</p></article>`,
  };
}

export function terms(ctx) {
  const c = ctx.config;
  return {
    title: `Terms | ${c.name}`, description: 'How you may use the site and the paid lists.',
    body: `${crumbs(ctx, [['Home', ''], ['Terms']])}
<article><h1>Terms</h1>
<p class="lead">Use the website freely. Check important facts yourself. Don't resell the paid lists.</p>
<h2>The website</h2><p>You may read, quote and link to any page. When you use our numbers or charts, name ${esc(c.name)} and link to the page. Please don't copy the site with a program to publish it again.</p>
<h2>The paid lists</h2><p>You may use a paid list inside your own company and for your own clients' work. You may not resell it or publish it.</p>
<h2>No guarantee</h2><p>We work from public filings and announcements, and those can be wrong or change later. We correct mistakes when we hear about them. Before you spend money because of something here, open the source and check it.</p>
<h2>Not investment advice</h2><p>Nothing here is an offer to sell shares, or advice to buy them.</p>
<h2>Contact</h2><p>${esc(c.owner)}, <a href="mailto:${esc(c.email)}">${esc(c.email)}</a>.</p>
<p class="note">Last changed ${day(c.published)}.</p></article>`,
  };
}

// ---------- Guides ----------

const copy = (title, text) => `<div class="template"><h3>${esc(title)}</h3><p>${esc(text).replace(/\n/g, '<br>')}</p><button type="button" class="quiet" data-copy="${esc(text)}">Copy</button></div>`;
const SEC_SEARCH = 'https://www.sec.gov/edgar/search/', SEC_HELP = 'https://www.sec.gov/resources-small-businesses/exempt-offerings/filing-form-d-notice';

const GUIDES_FIRST = [
  {
    slug: 'how-to-find-recently-funded-startups', name: 'How to find recently funded startups', title: 'How to find recently funded startups: 7 sources compared',
    description: 'Seven places to find startups that just raised money, how soon each one shows a raise, what it costs, and what it misses.',
    faq: [['What is the fastest way to find startups that just raised?', 'Look at Form D filings. In the US, a company usually has 15 days after the first investment to file, and that is often before it announces it.'], ['Is there a free list of recently funded startups?', 'Yes. Our list of new raises is free and links to every filing. ProjectStartups, from the same maker, lists announced raises with rounds and investors.'], ['Why would a startup file but not announce?', 'Some wait until the round is full or until a product is ready. Some never announce. The filing is a legal duty, and the announcement is a choice.']],
    body: (ctx) => `<p class="lead">Startups hire, buy software and look for suppliers in the months after a raise. To reach them in time, you have to hear about it early and be sure that it's true.</p>
<h2>Seven places to look</h2>
<div class="sheet cardsy" tabindex="0" role="region" aria-label="Seven places to look"><table><thead><tr><th scope="col">Source</th><th scope="col">How soon</th><th scope="col">Cost</th><th scope="col">What it misses</th></tr></thead><tbody>
<tr><th scope="row">SEC Form D filings</th><td data-l="How soon">Usually within 15 days of the first investment</td><td data-l="Cost">Free</td><td data-l="What it misses">The round, most investors, and raises outside US rules</td></tr>
<tr><th scope="row">Press release services</th><td data-l="How soon">The day of the announcement</td><td data-l="Cost">Free to read</td><td data-l="What it misses">Companies that don't pay for a release</td></tr>
<tr><th scope="row">News sites</th><td data-l="How soon">The day of the announcement, or later</td><td data-l="Cost">Mostly free</td><td data-l="What it misses">Rounds the editors don't pick</td></tr>
<tr><th scope="row">Investors' websites</th><td data-l="How soon">Days to months later</td><td data-l="Cost">Free</td><td data-l="What it misses">You have to check each investor yourself</td></tr>
<tr><th scope="row">LinkedIn</th><td data-l="How soon">The day of the announcement</td><td data-l="Cost">Free</td><td data-l="What it misses">Hard to search, so easy to miss</td></tr>
<tr><th scope="row">Job boards</th><td data-l="How soon">Weeks after the raise</td><td data-l="Cost">Free</td><td data-l="What it misses">The raise itself. Many new jobs are only a hint</td></tr>
<tr><th scope="row">Databases and lists</th><td data-l="How soon">It varies</td><td data-l="Cost">Mostly paid</td><td data-l="What it misses">Ask how old the rows are, and whether each one links to a source</td></tr>
</tbody></table></div>
<h2>Start with the filings</h2>
<p>A filing is a legal duty and an announcement is a choice, so filings often come first. You can search them yourself:</p>
<ol><li>Open the <a href="${SEC_SEARCH}">SEC's full-text search</a>, set the form type to D and choose the last seven days.</li><li>Skip names with "Fund", "LP", "Partners" or "Properties". Most Form D filings come from investment funds and property deals.</li><li>Open what is left. "Total amount sold" is the money raised so far.</li><li>Search the company's name in the news to see if it has announced the raise.</li></ol>
<p>We do this every day. <a href="${ctx.to('raises')}">See the startups we found</a>, or only the ones that are <a href="${ctx.to('not-announced')}">not in the news</a>.</p>
<h2>Check four things before you write to anyone</h2>
<ul class="plain"><li><b>Is it new money?</b> Form D/A is an update to an older filing, not a new raise.</li><li><b>Is it an investment?</b> Some filings are for loans.</li><li><b>Is it the right company?</b> Many startups share a name. Compare the city and the website.</li><li><b>Is it public?</b> If you only saw the filing, don't mention the raise in your message.</li></ul>
<h2>Make it a weekly habit</h2>
<p>Pick one market and look at it on the same day each week. Choose the ten companies that fit you best, and read their websites before you write. Ten good messages do more than a hundred copies of the same one. <a href="${ctx.to('guides/how-to-contact-a-startup-that-just-raised')}">How to write to a startup that just raised</a></p>`,
  },
  {
    slug: 'what-is-sec-form-d', name: 'What is SEC Form D?', title: 'What is SEC Form D? How to read one in two minutes',
    description: 'Form D is the notice a company files with the SEC when it raises money privately. What each field means, what it leaves out, and the mistakes people make.',
    faq: [['Is Form D public?', 'Yes. Anyone can read it for free on the SEC\'s website, EDGAR.'], ['Does every startup file a Form D?', 'No. Some raise money under other rules, some have no US investors, and some forget. A missing filing doesn\'t prove that there was no raise.'], ['Does a Form D mean that the round is finished?', 'No. A company files after the first investment. Compare "total amount sold" with "total offering amount" to see how much is still open.'], ['Does Form D show the investors?', 'Usually not. It gives the number of investors and the names of directors and executives. When an investor joins the board, that person can appear there.']],
    body: (ctx, d, records) => {
      const r = records.find((x) => Number(x.offered) > x.raised * 1.05 && x.firstSale && x.about) ?? records[0];
      return `<p class="lead">Form D is a short notice that a company sends to the US Securities and Exchange Commission (SEC) when it raises money privately. For anyone who follows startups, it is often the first public sign of a raise.</p>
<h2>When it is due</h2>
<p>A company has 15 days after the first sale, which is the day the first investor is committed to invest. A deadline on a weekend or a holiday moves to the next working day. <a href="${SEC_HELP}">The SEC explains the rule here</a>.</p>
<h2>What each field means</h2>
<div class="sheet"><table><thead><tr><th scope="col">Field</th><th scope="col">What it tells you</th></tr></thead><tbody>
<tr><th scope="row">Issuer</th><td>The legal name. It can be different from the name people know.</td></tr>
<tr><th scope="row">Industry group</th><td>The company picks one from a short list. Software companies often choose "Other Technology".</td></tr>
<tr><th scope="row">Issuer size</th><td>A range for its revenue. Many companies choose "Decline to Disclose".</td></tr>
<tr><th scope="row">Date of first sale</th><td>When the first investor committed.</td></tr>
<tr><th scope="row">Total offering amount</th><td>What the company wants to raise. It is a plan, not money.</td></tr>
<tr><th scope="row">Total amount sold</th><td>What it has raised so far. This is the number to use.</td></tr>
<tr><th scope="row">Related persons</th><td>Directors and executives. An investor on the board can be listed here.</td></tr>
<tr><th scope="row">Investors</th><td>How many have invested, not who they are.</td></tr>
</tbody></table></div>
${r ? `<h2>An example</h2><p>${esc(brand(r.name))} filed on ${day(r.date)}. It had raised ${usd(r.raised)}${Number(r.offered) > r.raised ? ` of the ${usd(Number(r.offered))} it was looking for` : ''}${r.firstSale ? `, and its first investor had committed on ${day(r.firstSale)}` : ''}. <a href="${ctx.to(`raises/${r.slug}`)}">See the raise</a> or <a href="${esc(r.url)}">open the filing</a>.</p>` : ''}
<h2>What it leaves out</h2>
<p>Form D doesn't give the name of the round, the company's value, its website or most of its investors. The SEC doesn't check it before it appears.</p>
<h2>Four common mistakes</h2>
<ul class="plain"><li><b>Counting updates as raises.</b> Form D/A changes an older filing.</li><li><b>Using the wrong amount.</b> "Offering amount" is the goal and "amount sold" is the result.</li><li><b>Including funds.</b> Venture funds and property deals file the same form. Look at the industry group.</li><li><b>Forgetting old money.</b> The amount can include earlier loans that turned into shares.</li></ul>
<h2>Where to find them</h2>
<p>Use the <a href="${SEC_SEARCH}">SEC's search</a> with the form type set to D. Or start from <a href="${ctx.to('raises')}">our daily list</a>, where funds and property are already taken out.</p>`;
    },
  },
  {
    slug: 'how-to-contact-a-startup-that-just-raised', name: 'How to write to a startup that just raised', title: 'How to write to a startup that just raised money, with 4 templates',
    description: 'Six rules and four short templates for sales, recruiting, investing and founders. Includes what to do when the raise is not public yet.',
    faq: [['How soon should I write after a raise?', 'As soon as you have a useful reason. When the raise is in the news, many others write in the same week, so a specific message matters more than speed.'], ['Should I mention the raise?', 'Only when the company has announced it. If you saw it in an SEC filing, write about what you offer. The team may not have been told.'], ['Who should I write to?', 'In a small startup, the founder. After a Series B, the person who runs the team you can help.']],
    body: (ctx) => `<p class="lead">A raise is a good reason to write, but a poor thing to write about. Founders in the news get the same "congrats on the raise" email many times. Here is how to send one that deserves an answer.</p>
<h2>Six rules</h2>
<ol><li><b>Find out if the raise is public.</b> If it is only in a filing, don't mention the money.</li><li><b>Say what you noticed.</b> A new product, a job post or a new country shows that you looked.</li><li><b>Offer something small and useful.</b> One finding about their website is worth more than a brochure.</li><li><b>Write to the person with the problem.</b> That is the founder in a small team, and the head of the team later.</li><li><b>Stay under 100 words and ask one question.</b> It should be easy to answer from a phone.</li><li><b>Follow up once, after about four days.</b> Then stop.</li></ol>
<h2>Four templates</h2>
<p>Fill in the brackets. If you can't fill them, you don't know the company well enough yet.</p>
${copy('Selling to them', 'Subject: [their product] and [the problem you solve]\n\nHi [first name],\n\nI saw that you are [what you noticed, for example: hiring your first two support people]. Teams at that point often run into [the problem].\n\nI looked at [their page or product] and found [one useful thing]. I can send you the details, free.\n\nWould that help?\n\n[Your name]')}
${copy('Recruiting for them', 'Subject: [role] for [company]\n\nHi [first name],\n\nYour [role] job has been open since [date]. I know [number] people who have done this at a company of your size, and one of them lives in [city].\n\nShall I send you two short profiles without names, so that you can see if they fit?\n\n[Your name]')}
${copy('Investing in them', 'Subject: [their market]\n\nHi [first name],\n\nI invest in [stage] companies in [market], including [one company they know]. I tried [their product] and liked [one specific thing].\n\nI know you may not be raising. Could we talk for 20 minutes before you do?\n\n[Your name]')}
${copy('Founder to founder', 'Subject: a question about [investor]\n\nHi [first name],\n\nI run [your company], and we are about to raise a [round]. You work with [investor], who also backs [another company].\n\nHow have they been to work with after the money arrived? One line is enough.\n\n[Your name]')}
<h2>What to leave out</h2>
<p>Don't list your clients, attach a deck or ask for "15 minutes to introduce ourselves". Don't guess at a problem they may not have. And don't write to ten people in the same company.</p>
<h2>Where to find the companies</h2>
<p>Start with <a href="${ctx.to('raises')}">new raises</a>, or choose a <a href="${ctx.to('markets')}">market</a> and look at who raised there. <a href="${ctx.to('guides/how-to-find-recently-funded-startups')}">Seven places to find funded startups</a> compares the other sources.</p>`,
  },
];

export const GUIDES = [...GUIDES_FIRST, ...MORE_GUIDES];

const GROUPS = [['find', 'Find startups with new money'], ['read', 'Understand filings and round sizes'], ['act', 'Write to startups and investors']];
const groupOf = (g) => g.group ?? { 'how-to-find-recently-funded-startups': 'find', 'what-is-sec-form-d': 'read' }[g.slug] ?? 'act';
const guideCards = (ctx, list) => `<ul class="grid">${list.map((g) => `<li><p class="who"><b><a href="${ctx.to(`guides/${g.slug}`)}">${esc(g.name)}</a></b></p><p>${esc(g.description)}</p></li>`).join('')}</ul>`;

export function guidePage(ctx, d, records, g) {
  const c = ctx.config;
  return {
    title: `${g.title} | ${c.name}`, description: g.description, type: 'article',
    data: [{ '@type': 'Article', headline: g.title, description: g.description, datePublished: g.published ?? c.published, dateModified: g.published ?? c.published, author: { '@type': 'Person', name: c.owner }, publisher: { '@type': 'Organization', name: c.name }, mainEntityOfPage: ctx.url }, trail(ctx, [['Home', ''], ['Guides', 'guides'], [g.name, ctx.path]]), faqData(g.faq)],
    body: `${crumbs(ctx, [['Home', ''], ['Guides', 'guides'], [g.name]])}
<article><h1>${esc(g.title)}</h1>
<p class="note">${esc(c.owner)}, ${day(g.published ?? c.published)}</p>
${g.body(ctx, d, records)}
${faq(g.faq)}</article>
<section aria-labelledby="next"><h2 id="next">Read next</h2>${guideCards(ctx, [...GUIDES.filter((x) => x !== g && groupOf(x) === groupOf(g)), ...GUIDES.filter((x) => groupOf(x) !== groupOf(g))].slice(0, 3))}</section>
${signup(ctx)}
${offer(ctx)}`,
  };
}

export const guidesIndex = (ctx) => ({
  title: `Guides | ${ctx.config.name}`, description: 'Nine short guides: find startups that just raised, read an SEC filing, judge a round size, and write to startups and investors.',
  data: [trail(ctx, [['Home', ''], ['Guides', 'guides']])],
  body: `${crumbs(ctx, [['Home', ''], ['Guides']])}<h1>Guides</h1><p class="lead">Short and practical, with numbers from our own records and links to the sources.</p>${GROUPS.map(([id, name]) => `<section aria-labelledby="g-${id}"><h2 id="g-${id}">${name}</h2>${guideCards(ctx, GUIDES.filter((g) => groupOf(g) === id))}</section>`).join('')}${signup(ctx)}`,
});

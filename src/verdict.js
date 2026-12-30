// Decides whether an article is a private company raising equity. Follows the owner's written rules (collector N2.1):
// YES needs a private company, equity money, and the article announcing that company getting it.
// Weak words such as "investment" or "secures financing" are never guessed: they become REVIEW and go to the owner.
import { findAmounts } from './values.js';

const MONEY = String.raw`(?:\p{Sc}|\b(?:US|C|A|S|HK|NZ)\$|\b(?:Rs\.?|INR|USD|EUR|GBP|CAD|AUD|SGD|JPY|CHF|SEK|NOK|DKK)\s?)\s?\d[\d.,]*\s?(?:[mbk]\b|bn\b|mn\b|million|billion|thousand|crore|cr\b|lakh)?`;
const ROUND = new RegExp(String.raw`\b(?:pre[- ]?seed|seed(?:\+|[- ](?:round|funding|financing|extension|investment|stage|raise|capital))|seed$|pre[- ]?series[- ][a-k]|series[- ]?[a-k][\d+]?|series seed|angel (?:round|funding|investment)|venture (?:round|funding|financing)|growth (?:round|equity|funding|financing)|bridge (?:round|funding)|extension round|(?:equity|funding|financing|fundraising|investment|capital|oversubscribed|initial|strategic) round|round (?:of (?:funding|financing)|led by)|equity (?:funding|financing|investment|fundraise|raise|capital)|first equity|venture capital (?:funding|investment|financing)|pre-a\+?|a\+ round|[\d.]+\s?(?:[mb]|bn|million|billion|cr|crore) round|venture and project financing|pre-?ipo)\b`, 'i');
const RAISES = /\b(?:raises?|raised|raising|to raise|bags?|bagged|lands|landed|land(?= (?:[$€£₹\d]|series|seed|over|more|nearly|US|Rs))|nabs?|snags?|scores?|grabs?|hauls in|pulls in|picks up|closes?|closed|secures?|secured|receives?|received|completes?|completed|announces?|announced|gets?|nets|attracts?|adds?|extends?|wins|inks|garners?|obtains?|collects?|takes in|reels in|brings?|unveils?)\b/i;
const STRONG_RAISES = /\b(?:raises?|raised|(?<!capital )raising|to raise|bags?|lands|landed|land(?= (?:[$€£₹\d]|series|seed|over|more|nearly|US|Rs))|nabs?|snags?|grabs?|pulls in|picks up|hauls in)\b/i;
const STEALTH = new RegExp(String.raw`\b(?:launch(?:es|ed)?|emerg(?:es|ed|ing)|debuts?|debuted|comes? out|came out|exits?|steps? out|unveils?)\b.{0,60}?\bwith\s+(?:more than |over |nearly |almost |up to )?${MONEY}`, 'iu');
const VALUED = /\b(?:hits?|reach(?:es|ed)|doubles?|triples?|quadruples?|valued at|at|soars? to|jumps? to|now worth|is worth|becomes? (?:a |the )?(?:\w+ )?unicorn|unicorn status|new valuation)\b.{0,60}\b(?:valuation|unicorn|after (?:new|fresh) funding)\b|\b(?:doubles?|triples?|quadruples?) (?:its )?valuation\b|\bworth \S+ (?:billion|million) after\b/i;
const BACKS = new RegExp(String.raw`\b(?:(?<!to )backs?|backed by|backing|doubles? down on|bets? on|bet on|(?:co-)?leads?\b.{0,40}\b(?:round|bet|series [a-k]|seed|raise|investment)|joins?\b.{0,60}\b(?:series [a-k]|round|raise)|invests? ${MONEY}.{0,30}? in|takes? a stake in)`, 'iu');
const INVESTS_IN = /\b(?:invests? in|(?:announces?|makes?|completes?|closes?|leads?)\s+(?:an? |its |new |strategic |growth |minority |significant |follow-on )*investment in|investment (?:from|by))\b/i;
const WITH_MONEY = new RegExp(String.raw`\bwith (?:a |an |over |more than |fresh )?${MONEY}`, 'iu');

const NO = [
  ['roundup', /\b(?:round-?up|weekly recap|week in review|recap[:\s]|news and updates|funding report|biggest stories|largest (?:funding|rounds)|(?:vc|venture|startup) (?:inflows?|funding|investments?)\b.{0,50}\b(?:rise|rises|falls?|drops?|plunges?|surges?|dips?|shatters|rebounds?|jumps?|continues|bounces|in (?:q[1-4]|january|february|march|april|may|june|july|august|september|october|november|december)))\b/i],
  ['roundup', /^(?:meet )?(?:\d+|five|seven|ten|nine|eight|six) (?:\w+ ){0,3}(?:startups?|companies|schemes)\b/i],
  ['roundup', /^[^,]{8,80}, [^,]{8,80},? (?:and|plus) (?:meet|challenging|more|why|how|what|the rise|a look)\b/i],
  ['rumour', /\b(?:in talks|talks to|initiates? (?:a )?process to|plans? to (?:deploy|invest)|(?:seeks?|plans?|aims?|looks?|looking|files?|hopes?|considering|weighs?|set|mulls?) (?:to rais\w+|raising)|opens? (?:a |its )?(?:new )?(?:investment|funding|seed|series [a-k]) round|nears? (?:a |deal))\b/i, 'Talks or plans, not a finished raise'],
  ['public_co', /\b(?:(?<!pre[- ]?)ipo|initial public offering|public offering|goes public|going public|files? to go public|registered direct|at-the-market|qip|pipe financing|rights issue|share price|shares (?:fall|rise|jump|slide)|post-ipo|business combination|\bspac\b|third quarter|second quarter|first quarter|fourth quarter|quarterly results|dividend|(?:cash|quarterly|monthly|declares?).{0,30}distributions?|certificateholders|key shareholder)\b/i],
  ['debt', /\b(?:debt|loans?|credit facilit(?:y|ies)|credit line|line of credit|term loan|revolv(?:er|ing)|bonds?|debentures?|senior (?:secured )?notes|notes? due|linked notes?|note transaction|promissory|asset-backed|\babs\b|\bclo\b|securiti[sz]ation|warehouse (?:facility|line)|mezzanine|project financ\w+|tax equity|construction financ\w+|refinanc\w+|non-?dilutive|receivables|(?:financing|subscription|equity|capital|\d+ (?:million|billion)) facility|royalty|structured (?:equity|credit)|hybrid capital|venture debt|growth capital to|private credit|alternative credit|convertible (?:notes?|debt|bonds?)|banking facility|funding program|reinsurance|government financing|final investment decision)\b/i],
  ['debt', /\b(?:from|with|led by) (?:[A-Z][\w&.]*\s){0,3}(?:Bank|Lender|Lending|Credit Union)\b/],
  ['other', /\b(?:regulation (?:a|cf)|reg (?:a|cf)|crowdfund\w*|kickstarter|token (?:sale|offering)|\bico\b|secondary (?:transaction|sale|share|round|tender)|tender offer|employee liquidity|self-fund\w*|structured settlement|legal settlement|reinvestment)\b/i],
  ['grant', /\b(?:grants?|awards?|awarded|prizes?|donat\w+|scholarships?|fellowships?|subsid(?:y|ies)|idiq|contract (?:award|worth|with)|sba|nih|nsf|barda|arpa-?\w*|mitacs|horizon europe|eic accelerator)\b/i],
  ['m&a', /\b(?:acquires?\b|acquired|acquisition of|to acquire|merg(?:es?|er|ing)|buyout|buys|majority (?:stake|investment|owner|interest)|controlling (?:stake|interest)|take-private|recapitali[sz]ation|platform investment|carve-?out|in partnership with management|divest\w*|minority stake acquisition|sale of|sells|equity commitments?|acquisition$)/i],
  ['not_funding', /\b(?:podcast|webinar|interview|opinion|how to|event calendar|agenda|appoints?|promot(?:es|ions?)|names? .{3,60} (?:as|to)\b.{0,30}(?:officer|chair|president|director|ceo|board)|recogni[sz]ed (?:as|in|by)|winners? of|celebrates?|milestone)\b/i],
  ['not_funding', new RegExp(String.raw`${MONEY}\s(?:in |of |worth of )(?:\w+ ){0,2}(?:partnerships?|contracts?|orders|revenues?|sales|arr|bookings|pre-orders|savings|damages|agreements?|project value)\b`, 'iu')],
];
const FUND = [
  /\b(?:clos(?:es|ed|ing)|rais(?:e|es|ed|ing)|launch(?:es|ed)?|announc(?:es|ed)|seeks?|targets?|hits?|holds?|completes?|secures?|unveils?|debuts?)\b.{0,90}\b(?<!\bto )(?<!\brais(?:e|es|ed|ing) (?:new |fresh |more |additional )?)funds?\b(?!ing)(?! (?:its|their|development|expansion|clinical|trials|research))/i,
  /\b[Ff](?:und|UND) (?:[IVX]{1,4}|\d)\b/, /\b(?:first|final|second|interim) clos(?:e|ing) (?:of|for|on|at)\b.{0,50}\bfund/i, /\bfund of funds\b/i, /\b(?:capital|investor) commitments\b/i, /\bfrom (?:lps|limited partners)\b/i, /\bassets under management\b/i,
  /\brais(?:e|es|ed)\b.{0,40}\bto (?:back|fund|invest in|support|bankroll|make)\b.{0,60}\b(?:founders?|startups?|start-ups|companies|moonshots|entrepreneurs|gap|bets)\b/i, /\brais(?:e|es|ed)\b.{0,30}\bfor (?:\w+[- ]){0,3}(?:startups|founders|companies)\b/i, /\bto close .{0,40}\b(?:funding|capital|investment|financing) gap\b/i, /\b(?:continuation|evergreen|debut|inaugural|flagship|co-investment) (?:fund|vehicle)\b/i, /\bfund deployment\b/i,
];
const INVESTOR_NAME = /\b(?:ventures?|vc|capital|partners|funds?|angels|equity|investments?|investors|asset management|holdings)$/i;
const VENTURE_NAME = /\b(?:ventures?|vc|venture (?:capital|partners|fund)|angels?|accelerator|combinator|seed fund|biotechnology partners)\b/i;
const FOREIGN = /(?:(?<!\p{L})(?:sammelt|erhält|Finanzierungsrunde|Millionen|Milliarden|recauda|ronda|millones|financiación|lève|levée|boucle|tour de|millions d'|milliards|reçoit|annonce|avslutar|finansieringsrunda|obtiene|anuncia|raccoglie|milioni|haalt|miljoen|zamyka|captação|milhões|investissement|inversión|kapitałową|construirá|devient|cierra|schließt|recibe|gibt|bekannt|alcanza|valoración|valorisée|waarde|verschuift|réévaluation|Neubewertung|herwaardering)(?!\p{L})|[\u3040-\u30ff\u4e00-\u9fff\uac00-\ud7af\u0600-\u06ff\u0400-\u04ff])/u;
const CHARITY = /\b(?:gala|charit\w+|gift from|philanthrop\w+|fundraiser|telethon|for (?:veterans|families in need|individuals with|st\. jude)|street medicine)\b/i;
const ADVISER = /\b(?:represents?|represented|advises|advised|acts? as (?:exclusive |sole |lead )*(?:counsel|advis[eo]r|placement agent)|serves? as (?:exclusive |sole |lead )*(?:counsel|advis[eo]r|placement agent))\b.{3,}/i;
const SPENDING = /\b(?:facility|plant|factory|campus|capacity|hiring|jobs|headquarters|office)\b/;
const OWN_SPENDING = /\binvests?\b.{0,30}?\bin (?:\w+ing\b|its\b|their\b|r&d\b|research\b)|\b(?:will|to) invest\b.{0,60}\b(?:manufacturing|operations|infrastructure|expansion)\b/i;
const PROJECT = /\b(?:\d+[- ]?(?:mw|gw|mwac|megawatt|gigawatt|acre|unit|bed|room)s?\b|solar projects?|storage projects?|wind (?:farm|project)|multifamily|condominium|hotel|resort|apartments?|senior living|communities\b|real estate (?:project|development)|land loan|portfolio of (?:solar|wind|properties)|(?:manufacturing|production|processing|oilseed) (?:facility|plant))/i;
const TICKER = /\(\s*(?:the\s+)?["“]?[^()]{0,40}?\b(?:NASDAQ|Nasdaq|NYSE(?: American| Arca)?|TSXV?|TSX-V|CSE|OTC(?:QB|QX|ID|PK)?|OTC Markets|ASX|LSE|AIM|KOSDAQ|KOSPI|KRX|HKEX|SEHK|SGX|Catalist|SIX|Euronext(?: \w+)?|FRA|XETRA|Oslo Børs|B3|BSE|NSE|TASE|Borsa Italiana|Nordic Growth Market|First North)\s?:\s?[A-Z0-9.]{1,8}/;

/** A ticker counts only when it follows the company the article is about, not one of its investors. */
export function isListed(title, opening) {
  if (TICKER.test(title)) return true;
  const start = opening.replace(/^.{0,120}?(?:PRNewswire|BUSINESS WIRE|GLOBE NEWSWIRE|Business Wire|ACCESS Newswire)[^-–—]{0,40}(?:--|–|—)+\s*/i, '');
  const m = start.match(TICKER);
  if (!m || m.index > 260) return false;
  return !/\b(?:led by|from|with|by|backed|investors?|participat\w+|joined|including|announced|raised|secured|closed)\b/i.test(start.slice(0, m.index));
}

/** "Acme raises $5M to fix loan software for hotels" -> "Acme raises $5M": the words after the purpose describe the product, not the deal. */
export function dealPart(head) {
  const at = head.search(new RegExp(`${RAISES.source}|${STEALTH.source}`, 'iu'));
  if (at < 0) return head;
  const after = head.slice(at), spots = [after.match(new RegExp(MONEY, 'iu')), after.match(ROUND), after.match(/\b(?:funding|financing|investment|capital|backing|stealth)\b/i)].filter(Boolean).map((m) => m.index + m[0].length);
  if (!spots.length) return head;
  const from = Math.min(...spots), purpose = after.slice(from).search(/(?:,|;|\s(?:to|for|as|so|amid|ahead of|in order to|aiming)\s)/i);
  const start = Math.max(head.slice(0, at).lastIndexOf(', '), head.slice(0, at).lastIndexOf('; ')) + 1; // the clause that holds the raise
  return head.slice(start, purpose < 0 ? undefined : at + from + purpose).trim();
}

const amountUsd = (text) => {
  const rate = { $: 1, '€': 1.1, '£': 1.3, INR: 0.012, CNY: 0.14, CAD: 0.72, AUD: 0.65, SGD: 0.75, HKD: 0.13, JPY: 0.0065, KRW: 0.0007, CHF: 1.15, SEK: 0.1 }; // only to tell a huge amount from a normal one
  return Math.max(0, ...findAmounts(text).map(({ value, currency }) => value * (rate[currency] ?? 1)));
};
// "Hastings Equity Partners" and "tax equity" are not a startup selling equity.
const plainEquity = (text) => text.replace(/\b(?:tax|structured|preferred|private) equity\b|\bequity (?:facility|commitments?)\b|\bequity (?:partners|capital partners|group|fund|firm)\b/gi, ' ');

/**
 * Returns { answer: 'YES' | 'REVIEW' | 'NO', code, why }.
 * title is the headline; opening is the first paragraphs, or the summary from the list when the article has not been opened yet.
 * full: the whole article was read, so silence about investors and rounds means something.
 */
export function verdict(title, opening = '', { full = false } = {}) {
  const no = (code, why = '') => ({ answer: 'NO', code, why });
  const review = (why, code = 'unclear') => ({ answer: 'REVIEW', code, why });
  // "Fresh off its Series A, Acme hires ...": the opening clause is old news.
  const head = title.replace(/\s+/g, ' ').trim().replace(/^(?:fresh off|on the heels of|after|following|months after|weeks after)\b[^,]{3,90},\s*/i, '');
  const first = opening.slice(0, 1600);
  const about = head.replace(/\b(?:from|led by|co-led by|backed by|with participation from|joined by|with backing from)\b.*$/i, ''); // the part before the investors
  if (/^\/?C ?O ?R ?R ?E ?C ?T ?I ?O ?N/i.test(head) && !first) return review('A correction notice; open it');
  if (FOREIGN.test(head)) return no('foreign', 'Not in English. The English release is read instead');
  const round = ROUND.test(plainEquity(head)), money = findAmounts(head).length > 0;
  const strong = STRONG_RAISES.test(head) && (money || /\b(?:new |fresh |additional )?(?:funding|capital(?! raising)|funds)\b/i.test(about));
  const raisedHere = strong || (RAISES.test(head) && round) || STEALTH.test(head) || (money && RAISES.test(head) && /\bin (?:new |fresh |additional |total |seed )?funding\b/i.test(head));
  const deal = dealPart(head); // debt, grant and similar words only count here when the headline announces a raise
  const roundInText = ROUND.test(plainEquity(first)), equityInText = roundInText || /\b(?:led by|co-led by|with participation from|equity)\b/i.test(plainEquity(first));

  if (isListed(head, first)) return no('public_co', 'The company has a stock ticker');
  const subject = head.split(RAISES)[0].trim().replace(/[,:].*$/, '');
  if (ADVISER.test(head)) return round || money ? review('A law firm or adviser wrote about its client; look for the company’s own news', 'investor_news') : no('other', 'A law firm or adviser writing about its client');
  if (/\breportedly\b/i.test(head)) return review('Reported by a newspaper, not announced', 'rumour');
  if (FUND.some((rule) => rule.test(about)) && !(round && !INVESTOR_NAME.test(subject))) return no('fund_close', 'An investment fund raising money');
  if (INVESTOR_NAME.test(subject) && (raisedHere || (money && /\b(?:closes?|secures?|completes?)\b/i.test(head))) && !round && !/\b(?:in|into)\b/i.test(head)) return FUND.some((rule) => rule.test(first)) || /\b(?:venture (?:capital )?firm|investment firm|private equity firm|asset manager)\b/i.test(first) ? no('fund_close', 'An investment firm raising money') : review('The name looks like an investment firm');
  if ((CHARITY.test(head) || /\bnon-?profits?\b/i.test(deal)) && !round) return no('grant', 'Charity or donations');
  for (const [code, rule, why] of NO) {
    const whole = code === 'roundup' || code === 'rumour' || code === 'm&a' || !raisedHere;
    const m = (whole ? head : deal).match(rule);
    if (!m) continue;
    // "Raises Series B, acquires X" is still a raise; "raises $20M in equity and debt" has a stated equity part.
    if (code === 'm&a') {
      const control = /majority|controlling|buyout|recapital|take-private/i.test(m[0]);
      if (!control && ((strong && money) || STEALTH.test(head) || /\b(?:funding|financing|investment|round|series [a-k]|seed)\b/i.test(head.slice(0, m.index)))) continue;
      if (raisedHere) return review('A raise and an acquisition in one headline');
    }
    if (code === 'debt' && (/\bequity\b/i.test(plainEquity(head)) || (round && !/mezzanine/i.test(m[0])))) return { answer: 'YES', code: 'equity_round', why: 'Equity and debt together; an equity part is stated' };
    if (code === 'grant' && ((round && raisedHere) || (!/\bgrants?\b/i.test(head) && (round || raisedHere)))) continue;
    if (code === 'not_funding' && raisedHere && !/^\p{Sc}|partnership|contract|revenue|sales/iu.test(m[0])) continue;
    if (code === 'other' && !why && round && !/secondary|tender|regulation|crowdfund/i.test(m[0])) continue;
    return no(code, why ?? `"${m[0]}"`);
  }
  if (PROJECT.test(raisedHere ? deal : head) && !round && !/\bseries\b/i.test(first)) return no('debt', 'Money for a building or energy project');
  if (!round && (OWN_SPENDING.test(head) || (/\b(?:investments? (?:in|at)|to invest|commits?|invests? .{0,30}? in(?:to)?)\b/i.test(head) && SPENDING.test(head.toLowerCase())))) return no('not_funding', 'The company is spending, not raising');

  const signal = raisedHere || round || VALUED.test(head) || BACKS.test(head) || INVESTS_IN.test(head) || WITH_MONEY.test(head) || (RAISES.test(head) && /\b(?:funding|financing|investment|investors?|capital|private placement|funds from|backing|raise)\b/i.test(head)) || (money && RAISES.test(head)) || /\btotal funding\b|\bnew (?:funding|investment|capital)\b|\bstrategic (?:investor|investment)\b|\bstealth\b|\bas (?:an? )?(?:strategic |lead )?investor\b|\bfunding\b|\binvests? in\b/i.test(head);
  const bodySignal = roundInText && /\b(?:raised|announced|closed|completed|secured|emerged|launched)\b/i.test(first) && (findAmounts(first).length > 0 || /\bled by\b/i.test(first));
  if (!signal && !bodySignal) return no('not_funding', 'No funding is mentioned');

  // Debt, grants or a control deal described in the first paragraphs, with no equity round named anywhere.
  if (!round && !roundInText && first) {
    if (/\b(?:term loan|credit facility|debt (?:financing|facility|funding)|loan agreement|senior secured|bonds?|notes offering|asset-backed|revolving|project financing|tax equity|non-?dilutive|convertible notes?)\b/i.test(first) && !/\b(?:equity (?:round|financing|investment|funding)|venture)\b/i.test(plainEquity(first))) return no('debt', 'The text describes a loan or other debt');
    if (/\b(?:majority (?:stake|investment|interest)|acquired by|has acquired|acquisition of|controlling|recapitali[sz]ation)\b/i.test(first) && !/\bventure\b/i.test(first)) return no('m&a', 'The text describes a control deal');
    if (/\b(?:private equity firm|lower[- ]middle[- ]market|middle[- ]market)\b/i.test(first) && !/\b(?:venture|minority)\b/i.test(first)) return /\bminority\b|growth investment/i.test(head) ? review('A private equity firm; it may be a minority stake') : no('m&a', 'The text describes a private equity deal');
    if (/\b(?:grant from|awarded|nonprofit|non-profit|501\(c\)|foundation(?:'s)? grant)\b/i.test(first) && !/\bled by\b/i.test(first)) return no('grant', 'The text describes a grant or award');
  }
  if (!round && !roundInText && FUND.slice(1).some((rule) => rule.test(first)) && /\b(?:venture capital firm|investment firm|private equity)\b/i.test(first)) return no('fund_close', 'An investment fund raising money');
  // The whole article was read and names neither a round nor an investor.
  if (full && !round && !roundInText && !/\bfrom (?:the )?[A-Z\d]/.test(head) && !/\b(?:led by|co-led by|participation (?:from|of)|backed by|investors? (?:include|includ|such as|led)|invested by|investment from|funding from|from (?:investors|angel)|joined by)\b/i.test(`${head} ${opening.slice(0, 5000)}`)) return review('No investor and no round is named');

  const huge = amountUsd(head) >= 300e6;
  // Money called financing, investment or capital may be a loan or a control deal, so it needs a round or named investors.
  const vague = new RegExp(String.raw`${MONEY}[- ]?(?:plus |in |of )?(?:\w+ ){0,3}(?:financing|investments?|capital|commitments?|facility)\b`, 'iu').test(head) || /\bstrategic (?:growth |minority )?investment\b|\bcumulative\b/i.test(head);
  const ledBy = /\b(?:led by|co-led by|with participation from)\b/i.test(head);
  // An investor writing about its own deal: real money, but the company's own news is the better source.
  if (/^(?:[\w.&'’-]+ ){0,8}?(?:announces? (?:an? |its |new |strategic |growth |minority )*investment in|invests? in)\b/i.test(head) && INVESTOR_NAME.test(head.split(/\b(?:announces?|invests?)\b/i)[0].replace(/[\s,]+$/, '').split(',')[0]) && !/\bstart-?up\b/i.test(head)) return review('An investor announced it; look for the company’s own news', 'investor_news');
  if (vague && !round && !ledBy && !roundInText && !STRONG_RAISES.test(head)) return review('It says financing or investment, but not that it is equity');
  if (/\binvests? in \S+(?: \S+)? and \S+/i.test(head) && !money) return review('More than one company');
  if (round || STEALTH.test(head) || (raisedHere && (!huge || STRONG_RAISES.test(head))) || (money && ledBy) || (money && !huge && /\bin (?:new |fresh |additional |total |seed )?funding\b/i.test(head))) return { answer: 'YES', code: 'equity_round', why: round ? 'A round is named in the headline' : 'The headline announces a raise' };
  if (roundInText && (signal || bodySignal)) return { answer: 'YES', code: 'equity_round', why: 'A round is named in the first paragraphs' };
  if (raisedHere && huge && equityInText) return { answer: 'YES', code: 'equity_round', why: 'Large raise with named investors' };
  if (VALUED.test(head) && !/\b(?:shares|stock|market cap)\b/i.test(head)) return { answer: 'YES', code: 'equity_round', why: 'A new valuation, which comes with a raise' };
  const venture = VENTURE_NAME.test(head.split(INVESTS_IN)[0]) || /\bfrom [^,]*\b(?:ventures?|vc)\b/i.test(head);
  if (BACKS.test(head) && (money || venture || /\bstart-?up\b/i.test(head)) && !/\bbacked by\b/i.test(head)) return { answer: 'YES', code: 'equity_round', why: 'An investor backs a startup' };
  if (INVESTS_IN.test(head) && venture) return { answer: 'YES', code: 'equity_round', why: 'A venture investor invests in a company' };
  if (/\b(?:secures?|bags?|gets?|receives?|closes?|adds?|completes?)\b/i.test(head) && money && !huge) return { answer: 'YES', code: 'equity_round', why: 'The headline announces new money' };
  if (/\b(?:total funding|private placement)\b/i.test(head) && money) return { answer: 'YES', code: 'equity_round', why: 'The headline gives new funding' };
  if (equityInText && money) return { answer: 'YES', code: 'equity_round', why: 'Investors or equity are named in the first paragraphs' };
  return review('It mentions an investment, but not that it is equity into a private company');
}

/** Should the article be opened? Wide on purpose: the decision is made again from the full text. */
export function worthOpening(title, summary = '') {
  const { answer, code } = verdict(title, summary);
  if (answer !== 'NO') return true;
  return code === 'not_funding' && !/\b(?:podcast|webinar|agenda|event|appoints?|promot\w+)\b/i.test(title)
    && /\b(?:funding|raised|investors?|round|series [a-k]|seed|stealth|venture|valuation|start-?up|launch(?:es|ed)?|backed)\b/i.test(`${title} ${summary}`);
}

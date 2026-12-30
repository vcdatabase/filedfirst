// Reads a funding announcement and pulls out company, amount, round and investors.
// Rules only, no AI: every value comes with the exact sentence it was read from. If a rule does not fit, the value stays empty.
import { FIRM_WORDS, nameKey, plain, withoutSuffix } from './names.js';
import { STATES, findAmounts, findDate, findRound, readPlace, writeAmount } from './values.js';
import { verdict } from './verdict.js';

// ---------- Sentences ----------

export function sentences(text) {
  const safe = text.replace(/\b(Inc|Ltd|Corp|Co|LLC|Pte|Dr|Mr|Ms|Mrs|St|No|vs|Jr|Sr|Prof|U\.S|U\.K|L\.P|N\.V|S\.A|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sept?|Oct|Nov|Dec|Mass|Calif|Conn|Colo|Tenn|Wash|Ill|Mich|Minn|Ore|Ariz|Fla|Pa|Va|Md|N\.Y|N\.J|N\.C|D\.C)\./g, '$1\u0001');
  return safe.split(/(?<=[.!?]["”’)]?)\s+(?=["“‘(]?[A-Z0-9a])/).map((part) => part.replaceAll('\u0001', '.').trim()).filter(Boolean);
}

// ---------- Investor names ----------

const SMALL_START = /^(a16z|[a-z]{1,3}[A-Z]\w|[a-z]+\d|blisce|firstminute|saas|byfounders|btov)/;
const looksNamed = (text) => /^[A-Z0-9À-Þ]/.test(text) || SMALL_START.test(text);
const KIND = '(?:investors?|backers?|shareholders?|angels?|business angels?|partners?|firms?|funds?|participants?|vcs?|supporters?)';
const KIND_PREFIX = new RegExp(`^(?:(?:the|a|an|its|our|both|all|several|some|other|additional|existing|new|returning|current|previous|prior|strategic|institutional|participating|leading|prominent|notable|key|early|seed|insider|international|global|local|fellow|follow-on|financial|industry|corporate|angel|venture|and|also|including)\\s+)*${KIND}\\b\\s*(?:,|:|–|-|such as|including|included|include|like|from|are|were)?\\s*`, 'i');
const NOT_A_NAME = new RegExp(`^(?:(?:a|an|the|its|our|other|others|additional|existing|new|several|various|undisclosed|unnamed|individual|strategic|angel|family|private|institutional|returning|select|leading|multiple|all|participating|current|certain|numerous)\\s+)*${KIND}?$|^(?:series|seed|pre-seed|round|company|companies|funding|financing|investors?|angels?|venture capital|customers?|ceo|cto|coo|cfo|founders?|co-founder|today|this|these|he|she|they|we|it|equity|debt|usd|eur)$`, 'i');
const ENDS = /\s+(?:also|to|for|as|in|on|with|which|that|who|whose|after|following|bringing|through|via|while|when|where|joined|joining|joins|participat\w*|invest(?:ed|ing|s)|took|taking|taken|contribut\w*|support\w*|return\w*|is|was|were|are|has|have|had|will|among|at|by|from|into|alongside|totaling|totalling|valuing|bring\w*|provid\w*|led|co-led|leading|backed|plus|based|announced|today|under|since|over|out)\b.*$/;
const LEGAL_IN_LIST = /,\s+(Inc|LLC|Ltd|L\.?P|LLP|Corp|PLC|GmbH|S\.A|N\.A|Pte)\b(\.?)/g;

/** Reads "A, B and C, a Boston investor, to build ..." as A, B, C. `known` holds names that contain "and". */
export function readNames(text, known = new Set()) {
  let rest = text.replace(/\([^)]*\)/g, ' ').replace(/["“”]/g, '').replace(/[’]/g, "'").replace(LEGAL_IN_LIST, ' $1$2').replace(/\b(Inc|Ltd|LLC|Corp)\.\s+(?=[A-Z][a-z]+\s+(?:\w+\s+)?(?:round|will|is|has|plans|said))/g, '$1; STOP ');
  rest = rest.replace(/\s+(?:as well as|along with|together with|alongside|plus|in addition to|joined by|and by|with participation from|with support from|and participation from)\s+/gi, ', ');
  const names = [];
  const pieces = rest.split(/[,;]\s*/).flatMap((piece) => {
    if (known.has(nameKey(piece))) return [piece];
    return piece.split(/\s+and\s+|^and\s+/);
  });
  let blanks = 0;
  for (let piece of pieces) {
    piece = piece.trim().replace(/[.:]+$/, '').trim();
    if (!piece) continue;
    if (piece.startsWith('STOP')) break;
    const kind = piece.match(KIND_PREFIX);
    // "Existing investors X" loses its label; "Partners Group" is a name and keeps it.
    if (kind && kind[0].length < piece.length && (/^[a-z]/.test(kind[0]) || /\s(?:investors?|backers?|shareholders?|angels?|participants?)\b/i.test(kind[0])) && looksNamed(piece.slice(kind[0].length))) piece = piece.slice(kind[0].length);
    const label = piece.match(FIRM_LABEL);
    if (label && looksNamed(piece.slice(label[0].length)) && !/^[A-Z]\w+ (?:Venture|Investment|Equity|Seed) (?:Fund|Company)/.test(piece)) piece = piece.slice(label[0].length);
    if (/^(?:As|In|With|Through|Since|While|When|During|Following|After|For|At|On|Fourteen|Thirteen|Twelve|Eleven|Ten|Nine|Eight|Seven|Six|Five|Four|Three|Two|Many|Most|Some|Both)\s+(?:of\s+)?(?:[a-z]|[A-Z]\w+ (?:customers|employees|users|clients|founders))/.test(piece)) break;
    piece = piece.replace(/^(?:the\s+)(?=[A-Z])/, '').replace(/^(?:including|from|by|of|with|led by|such as|like|both)\s+/i, '');
    const stops = ENDS.test(piece);
    piece = piece.replace(ENDS, '').replace(/['’]s\b.*$/, "").trim();
    if (looksNamed(piece) && piece.length >= 2 && piece.length <= 60 && piece.split(' ').length <= 7 && !NOT_A_NAME.test(piece) && !findAmounts(piece).length) {
      names.push(withoutSuffix(piece));
      blanks = 0;
    } else {
      // A description such as "a South Korean manufacturer" or "founder of X" may sit between names. Anything else ends the list.
      const describes = /^(?:an?|the|its|one of|founder|co-founder|partner|general partner|managing|former|ceo|president|other|others|several|additional|existing|new|angel|undisclosed|various|strategic|individual|family|part of|part-of|known|formerly)\b/i.test(piece);
      if (!describes || ++blanks > 1) break;
    }
    if (stops) break;
  }
  const seen = new Set();
  return names.filter((name) => !seen.has(nameKey(name)) && seen.add(nameKey(name)));
}

const LEAD = /\b(?:(?:jointly|co)[- ]?led|led|spearheaded|anchored|headed)(?:\s+(?:jointly|exclusively|solely))?\s+by\s+/i;
const LEAD_ACTIVE = /^(?:.*?,\s+)?(.{2,90}?)\s+(?:co-?led|led|is leading|leads|co-?leads|spearheaded|anchored)\s+(?:the|this|its|our|a|an|[A-Z][\w.&-]*(?:\s[A-Z][\w.&-]*){0,3}['’]s?)\s+(?:[\w$€£.-]+\s+){0,6}?(?:round|financing|investment|raise|funding)\b/;
const LEAD_JOINED = /\b(?:the|a|an|this)\s+([A-Z][\w&.'’ ]{1,50}?)-(?:co-)?led\s+(?:[\w$€£.-]+\s+){0,5}?(?:round|financing|investment|raise|funding)\b/; // "the GI Partners-led round"
const FIRM_LABEL = /^(?:[a-zA-Z][\w.-]*\s+){0,3}?(?:VC|venture capital|venture|investment|private equity|PE|growth equity|equity|series [a-k]|seed)\s+(?:firms?|funds?|investors?|compan(?:y|ies)|giants?|backers?|leads?)\s+(?=[A-Z0-9])/i;
const PART = [
  /\brais(?:ed|es|ing)\b.{0,70}?\bfrom\s+/i,
  /\b(?:participation|participations|support|backing|contributions?|investments?|commitments?|capital|funding)\s+(?:also\s+)?(?:from|by)\s+/i,
  /\b(?:round|financing|raise)\s+(?:also\s+)?(?:from|included|includes|including|saw participation from|was joined by|attracted)\s+/i,
  /\bjoined\s+(?:in the round\s+)?by\s+/i,
  /\b(?:investors?|backers?|participants?)\s+(?:in the (?:round|financing)\s+)?(?:also\s+)?(?:include[sd]?|including|are|were|such as)\s+/i,
  /\b(?:round|financing|funding)\b.{0,40}?\bbacked by\s+/i,
  /\bwith\s+(?=[^.]{2,200}?\s+(?:also\s+)?(?:joining|participating|investing|taking part|contributing)\b)/i,
  /\balongside\s+/i,
  /\b(?:named|added|welcomed|brought in)\s+(?=[^.]{2,120}?\s+as\s+(?:a\s+)?new\s+(?:strategic\s+)?investors?\b)/i,
];
const PART_ACTIVE = /^(.{2,260}?)\s+(?:also\s+|both\s+|all\s+)?(?:participated|invested|took part|contributed|participates|join(?:ed|s|ing)?\s+(?:in\s+)?(?:the|this|as)\s+(?:[\w-]+\s+){0,3}?(?:round|financing|investors?|syndicate))\b/;
const ABOUT_ROUND = /\b(?:round|financing|funding|invest\w*|rais\w*|participat\w*|backed)\b/i;
const EARLIER = /\b(?:previous|previously|prior|earlier|last year|past rounds?|to date it|historically)\b/i;
const EARLIER_TAIL = /[,;]?\s*\b(?:following|follows|after|on the heels of|builds on|building on|comes after|which came after)\b.*$/i;

/** What a person says is opinion, not a fact to copy. "The company said" without quotation marks is a fact. */
export const isQuote = (sentence) => /^["“]|["”]\s*$/.test(sentence) || (/["“”]/.test(sentence) && /\b(?:said|says|added|adds|noted|commented)\b/.test(sentence));

/** `year` is the year of the announcement; sentences about older years describe other rounds. */
export function readInvestors(texts, { company = '', year = '', known } = {}) {
  const found = new Map(); // key -> { name, role, sentence }
  const own = nameKey(company);
  const add = (names, role, sentence) => {
    for (const name of names) {
      const key = nameKey(name);
      if (!key || key === own || (own.length > 3 && key.startsWith(own + ' '))) continue;
      const before = found.get(key);
      if (!before || (role === 'Lead' && before.role !== 'Lead')) found.set(key, { name, role, sentence });
    }
  };
  for (const text of texts) {
    if (/^["“]/.test(text)) continue; // a quotation
    for (const full of sentences(text)) {
      if (isQuote(full) || !ABOUT_ROUND.test(full)) continue;
      const sentence = full.replace(EARLIER_TAIL, '');
      const oldYear = [...sentence.matchAll(/\b(20\d\d)\b/g)].some((m) => year && Number(m[1]) < Number(year));
      if (EARLIER.test(sentence) || oldYear) continue;
      const lead = sentence.match(LEAD);
      if (lead) {
        const after = sentence.slice(lead.index + lead[0].length);
        const cut = after.search(/,?\s+(?:with|and)\s+(?:additional\s+|strong\s+|significant\s+|continued\s+|further\s+)?(?:participation|support|backing|contributions?|investment)\b|,?\s+(?:joined by|alongside|as well as|along with)\b|,\s+with\s+/i);
        add(readNames(cut >= 0 ? after.slice(0, cut) : after, known), 'Lead', full);
      }
      const hyphen = sentence.match(LEAD_JOINED);
      if (hyphen) add(readNames(hyphen[1], known), 'Lead', full);
      const active = !lead && sentence.replace(/^(?:The|Its) (?:round|company).*?,\s*/, '').match(LEAD_ACTIVE);
      if (active) add(readNames(active[1], known).slice(-3), 'Lead', full);
      for (const pattern of PART) {
        const m = sentence.match(pattern);
        if (m) add(readNames(sentence.slice(m.index + m[0].length), known), 'Participant', full);
      }
      const joined = sentence.match(PART_ACTIVE);
      if (joined && !LEAD.test(joined[1])) add(readNames(joined[1].replace(/^.*\b(?:round|financing|funding)[^,]*,\s*(?:with\s+)?/i, ''), known), 'Participant', full);
    }
  }
  return [...found.values()];
}

// ---------- The whole announcement ----------

// ---------- The company's name ----------

const VERB = /\b(?:rais(?:es?|ed|ing)|secures?|secured|clos(?:es?|ed)|lands|landed|nabs?|bags?|bagged|completes?|completed|announc(?:es?|ed)|receives?|received|inks|grabs?|scores?|snags?|snaps up|pulls in|picks up|hauls in|banks|attracts?|nets|obtains|garners|emerg(?:es?|ed|ing)|launch(?:es|ed)|gets?|wins|reels in|collects|pockets|sees|discloses|hits|takes in|adds|expands|extends|brings|welcomes|scales|becomes|comes? out|debuts|exits|doubles|triples|quadruples|is worth|reaches|unveils|taps|to raise|in talks|valued|joins)\b/i;
const DESCRIBED = /^.*\b(?:startup|start-up|scale-?up|firm|company|platform|maker|developer|provider|specialist|spinout|spin-out|spin-off|unicorn|pioneer|innovator|operator|marketplace|app|brand|chain|retailer|lender|manufacturer|insurer|studio|venture|fintech|biotech|medtech|healthtech|insurtech|proptech|edtech|deeptech|agritech|spacetech|Startup|Spinout|Spin-Out|Unicorn)\s+(?=[A-Z0-9]|[a-z][\w.]*$)/;
const LAND = /^(?:India|Germany|France|Britain|UK|US|America|China|Japan|Israel|Canada|Australia|Singapore|Sweden|Finland|Denmark|Norway|Spain|Italy|Switzerland|Austria|Belgium|Ireland|Poland|Estonia|Portugal|Brazil|Africa|Europe|Netherlands|Ukraine|Turkey|Indonesia|London|Paris|Berlin|Munich|Bengaluru)['’]s\s+/;
const OPENER = /^(?:as|after|amid|on|with|beyond|following|from|in|at|engineering|building|why|how|when|while|backed|founded|formerly|a|an|the|led)\b/i;
// "Felicis leads $7.5M bet on Unsiloed AI": the company comes after the investor.
const INVESTOR_FIRST = /^(.+?)\s+(?:invests?(?:\s.{1,30}?)?\s+in(?:to)?|(?:announces?|makes?|completes?|leads?|closes?)\s+(?:an?\s|its\s)?(?:\w+\s){0,3}?investment\s+in|backs?|bets?\s+on|(?:co-)?leads?\s.{2,50}?\s(?:in|on|for|into))\s+(.+)$/i;
const AFTER_NAME = /\s+(?:to|as|for|in|on|with|at|and its|amid|after|following|alongside|through|via|ahead|from|against|toward|towards|while|by)\s.*$|[,:;].*$|['’]s\b.*$|\s+[$€£]?\d.*$/;

// Words that start an article but are never a company by themselves.
const NOT_ALONE = /^(?:dutch|danish|french|german|british|swedish|finnish|norwegian|italian|spanish|swiss|austrian|belgian|irish|polish|estonian|portuguese|indian|chinese|japanese|korean|israeli|canadian|australian|american|european|ukrainian|turkish|czech|lithuanian|latvian|greek|brazilian|african|nordic|india|germany|france|britain|italy|spain|sweden|israel|uk|us|eu|ai|the|a|an|md|ceo|series [a-k]|seed|pre-seed)$/i;
const NOT_A_COMPANY = /\b(?:alums?|alumni|veterans?|founders?|researchers?|engineers?|executives?|staffers?|professors?|scientists?|duo|startups?|investors?|vcs)$/i;

/** The longest start or end of the phrase that the article itself uses, whichever the article mentions first. */
function asInText(phrase, text) {
  const words = phrase.split(' '), low = ` ${text.toLowerCase()} `;
  const place = (candidate) => {
    const at = low.search(new RegExp(`(?<![\\p{L}\\d])${candidate.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\d])`, 'u'));
    return at < 0 ? Infinity : at;
  };
  let best = { at: Infinity, name: '' };
  for (const list of [words.map((_, i) => words.slice(0, words.length - i)), words.map((_, i) => words.slice(i))]) {
    const name = list.map((part) => part.join(' ')).find((candidate) => /^[A-Z0-9À-Þ]|^[a-z]+[A-Z.]/.test(candidate) && candidate.length > 1 && !NOT_ALONE.test(candidate.replace(/\./g, '')) && place(candidate) < Infinity);
    if (name && (place(name) < best.at || (place(name) === best.at && name.length > best.name.length))) best = { at: place(name), name };
  }
  return best.at === Infinity ? '' : text.slice(best.at - 1, best.at - 1 + best.name.length);
}

/** known: names the page itself gives, from "About X" and "SOURCE X", strongest first. */
export function companyFrom(title, opening, tags = [], known = []) {
  const head = title.replace(/[™®©]/g, '').replace(/^(?:exclusive|breaking|scoop)\s*[:|-]\s*/i, '').trim();
  const inTitle = ` ${nameKey(head)} `, named = known.filter(Boolean).map(withoutSuffix).find((name) => name.length > 1 && inTitle.includes(` ${nameKey(name)} `));
  const invests = head.match(INVESTOR_FIRST);
  let left, investor = '';
  if (invests && /^[A-Z0-9]/.test(invests[2]) && !/\b(?:rais\w+|secures?|closes)\b/i.test(invests[1])) {
    left = invests[2].replace(AFTER_NAME, '');
    if (!/\b(?:vcs|investors|alums?)\b/i.test(invests[1]) && invests[1].split(' ').length <= 7) investor = withoutSuffix(invests[1].replace(/^.*,\s+(?=[A-Z])/, ''));
  } else {
    const verb = head.match(VERB);
    left = (verb ? head.slice(0, verb.index) : head).trim();
    const parts = left.split(/[,:]\s+|,$/).filter(Boolean);
    if (parts.length > 1) left = OPENER.test(parts.at(-1)) || !/^[A-Z0-9]/.test(parts.at(-1)) ? parts[0] : OPENER.test(parts[0]) || parts[0].split(' ').length > 4 ? parts.at(-1) : parts[0];
  }
  if (named && nameKey(named) !== nameKey(investor)) return { company: named, investor };
  left = left.replace(/^.*?[-‑–](?:based|backed|led|founded)\s+(?=[A-Z0-9])/i, '').replace(LAND, '').replace(/\s*\([^)]*\)/g, '').replace(/\s+(?:has|just|today|successfully|officially|to|is)$/i, '').trim();
  if (left.split(' ').length > 5) left = left.replace(/['’]s\s.*$/, ''); // "Monzo's valuation jumps to ... as it raises"
  if (/\s(?:who|behind|that|of)\s/.test(left)) return { company: '', investor }; // "Founder who sold Fig": the headline doesn't name the company
  const tag = tags.filter((t) => left.toLowerCase().endsWith(t.toLowerCase())).sort((a, b) => b.length - a.length)[0];
  if (tag) left = tag;
  else if (DESCRIBED.test(left)) left = left.replace(DESCRIBED, '');
  if (/^\/?C ?O ?R ?R ?E ?C ?T ?I ?O ?N/.test(left)) left = known.find(Boolean) ?? '';
  return { company: withoutSuffix(asInText(left, opening) || left), investor };
}

const WIRE = /^(.{2,120}?)[\s,–-]*\(?\/?\s*(?:PRNewswire|GLOBE NEWSWIRE|Business Wire|BUSINESS WIRE|ACCESS Newswire|EIN Presswire|Newswire)[^-–—]{0,60}(?:--|–|—)+\s*/i;
const STOP_AT = /^(?:about\b.{0,60}|source\b.{0,80}|media contacts?\b.*|press contacts?\b.*|contacts?:?|forward[- ]looking.*|\(c\) by.*|related (?:articles|links|posts).*|read (?:also|more|next).*|also from this source.*|modal title.*|share this.*|join (?:us|the).*|sign up.*|subscribe.*)$/i;

/**
 * page: a page from readHtml. hint: { title, date, tags, source } from the list where the article was found.
 * Returns { company, amount, round, investors, date, place, website, about, evidence } or { skip: reason }.
 */
export function readAnnouncement(page, hint = {}, known = new Set()) {
  const lines = page.lines.filter((line) => !line.chrome).map((line) => line.text);
  const title = hint.title || page.headings.find((h) => h.level === 1)?.text || page.headings.find((h) => verdict(h.text).answer !== 'NO')?.text || page.meta['og:title'] || page.title;
  if (!title) return { skip: 'No headline' };
  const source = lines.map((line) => line.match(/^SOURCE:?\s+(.{2,80})$/)?.[1]).find(Boolean) ?? '';

  let start = lines.findIndex((line) => WIRE.test(line));
  const wire = start >= 0 ? lines[start].match(WIRE) : null;
  const headline = lines.findIndex((line) => line === title);
  // The story starts at the first long paragraph, or at a short sentence that already talks about the raise.
  if (start < 0) start = lines.findIndex((line, i) => i > headline && (line.length > 80 || (line.length > 35 && /[.!?]["”]?$/.test(line) && /\b(?:rais\w+|funding|round|led by|secured|closed)\b/i.test(line))));
  if (start < 0) return { skip: 'No text could be read' };
  const body = [];
  for (const line of lines.slice(start)) {
    if (body.length && STOP_AT.test(line)) break;
    body.push(line);
  }
  let place = '', opening = body[0];
  if (wire) {
    opening = opening.slice(wire[0].length);
    place = readPlace(wire[1].replace(/[,/]?\s*\b(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.?\s+\d.*$/i, ''));
  } else {
    const city = opening.match(/^([A-Z][A-Z .'-]{2,30}),\s+([A-Z]{2})\b,?\s*(?:[-–—]+\s*)?/);
    if (city && STATES[plain(city[2])]) {
      place = readPlace(`${city[1]}, ${city[2]}`);
      opening = opening.slice(city[0].length);
    }
  }
  body[0] = opening;
  const { answer, code, why } = verdict(title, body.slice(0, 14).join(' '), { full: !hint.headlineOnly });
  if (answer === 'NO') return { skip: why, code };
  const abouts = lines.map((line) => line.match(/^about\s+(?:the\s+)?([A-Z0-9][^:.]{1,58}?)\s*(?::.*)?$/i)?.[1]).filter(Boolean);
  const { company, investor } = companyFrom(title, body.slice(0, 3).join(' '), hint.tags ?? [], [...abouts, source, hint.source]);
  if (!company || company.length > 60 || company.split(' ').length > 7 || !/[A-Z0-9]/.test(company) || NOT_A_COMPANY.test(company)) return { skip: 'The company name is not clear' };

  const date = (wire && findDate(wire[0])) || hint.date || findDate(lines.slice(Math.max(0, headline), start).join(' ')) || findDate(page.meta['article:published_time'] ?? page.meta.time ?? '');
  const evidence = [];
  const note = (column, value, sentence) => evidence.push({ column, value, sentence });

  // The headline's amount is this round's amount. Totals and valuations are ignored.
  const near = body.slice(0, 6).filter((line) => !/^["“]/.test(line)).flatMap(sentences);
  const wanted = [title, ...near];
  let amount = null, amountText = '';
  for (const sentence of wanted) {
    const usable = findAmounts(sentence).filter(({ at, end }, i, found) => {
      const before = sentence.slice(Math.max(found[i - 1]?.end ?? 0, at - 45), at), after = sentence.slice(end, end + 30);
      return !/\b(?:total(?:ing)?(?: funding)?|to date|valuation|valued|valuing|revenue|market|worth|bringing|sales|assets|over the past|grant)\b[^.]{0,40}$/i.test(before) && !/^\s*(?:in )?(?:total|valuation|post-money|pre-money|in revenue|ARR|market|grant|in annual|in sales)/i.test(after) && !/^\s*(?:million|billion)?\s*(?:pre|post)-?money/i.test(after);
    });
    if (usable.length && /\b(?:rais|secur|round|financ|fund|invest|clos|land|nab|bag|seed|series|stealth|launch|emerg|debut|receiv|ink|back)/i.test(sentence)) {
      [amount] = usable;
      amountText = sentence;
      break;
    }
  }
  if (amount) note('funding_amount', writeAmount(amount), amountText);
  // The round is taken only from sentences about this raise: the headline, the sentence with the amount, or the one naming the lead.
  const roundText = [title, ...near.slice(0, 14)].map((sentence) => sentence.replace(EARLIER_TAIL, '')).find((sentence, i) => {
    if (!findRound(sentence) || EARLIER.test(sentence) || (date && [...sentence.matchAll(/\b(20\d\d)\b/g)].some((m) => m[1] < date.slice(0, 4)))) return false;
    const money = findAmounts(sentence);
    if (i === 0 || money.some((m) => m.value === amount?.value)) return true;
    return !money.length && (LEAD.test(sentence) || LEAD_ACTIVE.test(sentence) || LEAD_JOINED.test(sentence) || /\b(?:the|this|its)\s+(?:\w+\s+)?(?:series|seed|pre-seed)\b|\btoday announced\b/i.test(sentence));
  }) ?? '';
  const round = findRound(roundText);
  if (round) note('funding_round', round, roundText);

  const investors = readInvestors([title, ...body.slice(0, 25)], { company, year: date.slice(0, 4), known });
  if (investor && !investors.some((i) => nameKey(i.name) === nameKey(investor))) investors.unshift({ name: investor, role: 'Participant', sentence: title });
  for (const { name, role, sentence } of investors) note(role === 'Lead' ? 'lead_investor' : 'investors', name, sentence);
  if (!amount && !round && !investors.length) return { skip: 'No amount, round or investor could be read' };

  // "About Company" gives the description and usually the website.
  const aboutAt = lines.findIndex((line) => /^about\b/i.test(line) && nameKey(line.replace(/^about\s+/i, '')).startsWith(nameKey(company)));
  const about = aboutAt >= 0 ? (lines[aboutAt].length > 90 ? lines[aboutAt].replace(/^about\s+[^:.]{0,60}:\s*/i, '') : lines[aboutAt + 1] ?? '') : '';
  const website = ownLink(page.links, company, about);
  if (place) note('headquarters', place, `Place at the start of the announcement: ${wire?.[1] ?? place}`);
  const hq = about.match(/\bheadquartered in ([A-Z][^.;(]{2,60}?)(?=,?\s+(?:and|with|the|its|it|serving|where|works)\b|[.;(]|$)/)?.[1];
  if (hq && readPlace(hq)) {
    place = readPlace(hq).split(', ').length > 1 ? readPlace(hq) : place;
  }
  return { company, amount, round, investors, date, place, website, about: firstSentences(about), title, evidence, links: page.links, doubt: answer === 'REVIEW' ? why : '', text: `${title} ${body.join(' ')} ${about}` };
}

const NOT_A_SITE = /(?:^|\.)(?:linkedin|twitter|x|facebook|instagram|youtube|tiktok|prnewswire|globenewswire|businesswire|accessnewswire|cision|google|apple|crunchbase|medium|bit|mailto|eu-startups|techcrunch|vcnewsdaily|finsmes|alleywatch|wikipedia|github)\./i;
/** A link counts as the company's site only if its address contains the company's name, or the About text ends with it. */
export function ownLink(links, name, about = '') {
  const words = nameKey(name).split(' '), joined = words.join('');
  const home = (url) => new URL(url).origin + '/';
  const usable = links.filter((link) => !NOT_A_SITE.test(new URL(link.url).hostname.replace(/^www\./, '')));
  const host = (link) => new URL(link.url).hostname.replace(/^www\./, '').replace(/[^a-z0-9.]/g, '');
  const inName = usable.find((link) => {
    const stem = host(link).split('.')[0];
    return host(link).replaceAll('.', '').startsWith(joined) || (stem.length >= 4 && joined.startsWith(stem)) || (joined.length >= 4 && stem.includes(joined));
  });
  if (inName) return home(inName.url);
  const listed = usable.filter((link) => about && link.text && about.includes(link.text) && /^(?:https?:\/\/|www\.)?[\w-]+(?:\.[\w-]+)+/.test(link.text));
  return listed.length === 1 ? home(listed[0].url) : '';
}

export function firstSentences(text, limit = 320) {
  let out = '';
  for (const sentence of sentences(text)) {
    if (/\b(?:for more information|learn more|visit|follow (?:us|the))\b/i.test(sentence)) break;
    if (out && out.length + sentence.length > limit) break;
    out += (out ? ' ' : '') + sentence;
    if (out.length > 140) break;
  }
  return out.slice(0, 500);
}

export { FIRM_WORDS };

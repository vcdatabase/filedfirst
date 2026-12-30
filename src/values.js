// Reads money, round names, dates and places. Nothing is guessed: no match gives an empty value.
import { plain } from './names.js';

const SIGNS = [
  [/^US\$|^USD|^\$/i, '$'], [/^(C|CA)\$|^CAD/i, 'CAD'], [/^(A|AU)\$|^AUD/i, 'AUD'], [/^S\$|^SGD/i, 'SGD'], [/^HK\$/i, 'HKD'], [/^€|^EUR/i, '€'], [/^£|^GBP/i, '£'],
  [/^₹|^INR|^Rs/i, 'INR'], [/^RMB|^CNY/i, 'CNY'], [/^¥|^JPY/i, 'JPY'], [/^CHF/i, 'CHF'], [/^SEK/i, 'SEK'], [/^KRW|^₩/i, 'KRW'], [/^(?:NT\$|TWD)/i, 'TWD'], [/^(NOK|DKK|PLN|NZD|BRL|AED|HKD|CZK|HUF|ILS|MYR|THB|IDR|TRY|ZAR|MXN|PHP)/i, null],
];
const SIZE = { billion: 1e9, bn: 1e9, b: 1e9, million: 1e6, mm: 1e6, mn: 1e6, mln: 1e6, m: 1e6, thousand: 1e3, k: 1e3, crore: 1e7, cr: 1e7, lakh: 1e5 };
const AMOUNT = /(US\$|CA?\$|AU?\$|S\$|HK\$|\$|€|£|₹|¥|₩|\b(?:USD|EUR|GBP|CAD|AUD|SGD|CHF|SEK|KRW|JPY|RMB|CNY|INR|TWD|NOK|DKK|PLN|NZD|BRL|AED|HKD|CZK|HUF|ILS|MYR|THB|IDR|TRY|ZAR|MXN|PHP|Rs\.?))\s?(\d[\d,]*(?:\.\d+)?)[\s-]?(billion|million|thousand|crore|lakh|bn|mln|mm|mn|cr|m|k|b)?(?![\w])/gi;
const WORDED = /\b(\d[\d,]*(?:\.\d+)?)\s?(billion|million)\s(dollars|euros|pounds)\b/gi;

export function findAmounts(text) {
  const found = [];
  for (const m of text.matchAll(AMOUNT)) {
    const currency = SIGNS.find(([sign]) => sign.test(m[1]))[1] ?? m[1].toUpperCase();
    found.push({ value: Math.round(Number(m[2].replaceAll(',', '')) * (SIZE[m[3]?.toLowerCase()] ?? 1)), currency, at: m.index, end: m.index + m[0].length });
  }
  for (const m of text.matchAll(WORDED)) found.push({ value: Math.round(Number(m[1].replaceAll(',', '')) * SIZE[m[2].toLowerCase()]), currency: { dollars: '$', euros: '€', pounds: '£' }[m[3].toLowerCase()], at: m.index, end: m.index + m[0].length });
  return found.sort((a, b) => a.at - b.at);
}

export function writeAmount({ value, currency }) {
  for (const [size, letter] of [[1e9, 'B'], [1e6, 'M'], [1e3, 'K']]) if (value >= size) return `${currency}${Math.round((value / size) * 100) / 100}${letter}`;
  return `${currency}${value}`;
}

const ROUND_WORD = '(?:round|funding|financing|investment|raise|capital|extension)';
const ROUNDS = [
  [/\bpre[- ]?series[- ]a\b/i, () => 'Pre-Series A'],
  [/\bseries[- ]([a-k])(?:[- ]?\d)?\b(?!\s+(?:of|preferred))/i, (m) => (m[1].toUpperCase() >= 'F' ? 'Series F+' : `Series ${m[1].toUpperCase()}`)],
  [/\bpre[- ]?seed\b/i, () => 'Pre-Seed'],
  [new RegExp(`\\bseed(?:\\s?\\+|[- ]plus|[- ]extension)`, 'i'), () => 'Seed+'],
  [new RegExp(`\\bseed(?:[- ]stage)?\\s+(?:\\w+\\s+)?${ROUND_WORD}|\\bin seed\\b|\\bseed\\b(?=\\s*(?:to|led|$|[,.]))|\\d\\s?(?:m|million)?\\s+seed\\b`, 'i'), () => 'Seed'],
  [new RegExp(`\\bgrowth[- ](?:equity\\s+|stage\\s+)?${ROUND_WORD}`, 'i'), () => 'Growth'],
  [new RegExp(`\\bstrategic\\s+(?:growth\\s+)?${ROUND_WORD}`, 'i'), () => 'Strategic'],
  [new RegExp(`\\bbridge\\s+${ROUND_WORD}`, 'i'), () => 'Bridge'],
];
export function findRound(text) {
  for (const [pattern, name] of ROUNDS) {
    const m = text.match(pattern);
    if (m) return name(m);
  }
  return '';
}

const MONTHS = 'jan feb mar apr may jun jul aug sep oct nov dec'.split(' ');
export function findDate(text) {
  const iso = text.match(/\b(20\d\d)-(\d\d)-(\d\d)\b/);
  if (iso) return iso[0];
  const m = text.match(/\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.?\s+(\d{1,2}),?\s+(20\d\d)\b/i);
  return m ? `${m[3]}-${String(MONTHS.indexOf(m[1].toLowerCase()) + 1).padStart(2, '0')}-${m[2].padStart(2, '0')}` : '';
}

const STATES = Object.fromEntries((`AL:Ala.:Alabama|AK:Alaska:Alaska|AZ:Ariz.:Arizona|AR:Ark.:Arkansas|CA:Calif.:California|CO:Colo.:Colorado|CT:Conn.:Connecticut|DE:Del.:Delaware|FL:Fla.:Florida|GA:Ga.:Georgia|` +
  `HI:Hawaii:Hawaii|ID:Idaho:Idaho|IL:Ill.:Illinois|IN:Ind.:Indiana|IA:Iowa:Iowa|KS:Kan.:Kansas|KY:Ky.:Kentucky|LA:La.:Louisiana|ME:Maine:Maine|MD:Md.:Maryland|MA:Mass.:Massachusetts|MI:Mich.:Michigan|MN:Minn.:Minnesota|` +
  `MS:Miss.:Mississippi|MO:Mo.:Missouri|MT:Mont.:Montana|NE:Neb.:Nebraska|NV:Nev.:Nevada|NH:N.H.:New Hampshire|NJ:N.J.:New Jersey|NM:N.M.:New Mexico|NY:N.Y.:New York|NC:N.C.:North Carolina|ND:N.D.:North Dakota|OH:Ohio:Ohio|` +
  `OK:Okla.:Oklahoma|OR:Ore.:Oregon|PA:Pa.:Pennsylvania|RI:R.I.:Rhode Island|SC:S.C.:South Carolina|SD:S.D.:South Dakota|TN:Tenn.:Tennessee|TX:Texas:Texas|UT:Utah:Utah|VT:Vt.:Vermont|VA:Va.:Virginia|WA:Wash.:Washington|` +
  `WV:W.Va.:West Virginia|WI:Wis.:Wisconsin|WY:Wyo.:Wyoming|DC:D.C.:District of Columbia`).split('|').flatMap((line) => line.split(':').map((form) => [plain(form), line.split(':')[2]])));
// News agencies write these cities without a state.
const BIG_CITIES = { 'san francisco': 'California', 'los angeles': 'California', 'san diego': 'California', 'new york': 'New York', boston: 'Massachusetts', chicago: 'Illinois', seattle: 'Washington', austin: 'Texas', dallas: 'Texas', houston: 'Texas', atlanta: 'Georgia', miami: 'Florida', denver: 'Colorado', philadelphia: 'Pennsylvania', pittsburgh: 'Pennsylvania', phoenix: 'Arizona', 'las vegas': 'Nevada', 'salt lake city': 'Utah', minneapolis: 'Minnesota', detroit: 'Michigan', cincinnati: 'Ohio', cleveland: 'Ohio', baltimore: 'Maryland', 'san jose': 'California', nashville: 'Tennessee', washington: 'District of Columbia' };
const caseName = (text) => (text === text.toUpperCase() ? text.toLowerCase().replace(/(^|[\s\-'.])(\p{L})/gu, (_, gap, letter) => gap + letter.toUpperCase()) : text);
export function readPlace(text) {
  const parts = text.split(/\s+(?:and|&)\s+/i)[0].split(',').map((part) => part.trim()).filter(Boolean);
  const city = caseName(parts[0] ?? '');
  if (!city || /\d/.test(city) || city.length > 40) return '';
  const state = STATES[plain(parts[1])] ?? (parts.length === 1 ? BIG_CITIES[plain(city)] : undefined);
  if (state) return `${city === 'New York' ? 'New York City' : city}, ${state}, United States`;
  return [city, ...parts.slice(1).filter((part) => !findDate(part))].join(', ');
}

export { STATES };

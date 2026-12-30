// Puts rounds, places, sectors and money into one form, so raises can be counted together.
import { nameKey, plain } from '../names.js';
import { findAmounts } from '../values.js';

export const DAY = 86_400_000;
export const addDays = (date, days) => new Date(Date.parse(date) + days * DAY).toISOString().slice(0, 10);
export const daysBetween = (from, to) => Math.round((Date.parse(to) - Date.parse(from)) / DAY);

// ---------- Rounds ----------
export const ROUNDS = ['Pre-Seed', 'Seed', 'Seed+', 'Series A', 'Series B', 'Series C', 'Series D', 'Series E', 'Series F+', 'Growth', 'Strategic', 'Bridge', 'Other', 'Not stated'];
export function cleanRound(round) {
  const text = String(round ?? '').trim();
  if (!text) return 'Not stated';
  const exact = ROUNDS.find((r) => r.toLowerCase() === text.toLowerCase());
  if (exact) return exact;
  if (/^pre[- ]series a/i.test(text)) return 'Seed+';
  const letter = text.match(/^series\s*([a-z])\+?$/i)?.[1].toUpperCase();
  if (letter) return letter >= 'F' ? 'Series F+' : `Series ${letter}`;
  return 'Other';
}

// ---------- Sectors ----------
const SAME_SECTOR = { biotech: 'BioTech', healthcare: 'HealthTech', semiconductor: 'Semiconductors', legaltech: 'LegalTech', industrial: 'Industrial Tech', immunology: 'Immunotherapy', 'home service': 'Home Services', 'medical device': 'MedTech' };
/** Too wide to say anything about a market by themselves. */
export const WIDE = new Set(['B2B', 'B2C', 'Enterprise', 'SaaS/Software', 'Hardware', 'Automation', 'Infrastructure', 'Consumer', 'AI/ML']);
export const cleanSectors = (text) => [...new Set(String(text ?? '').replace(/[\u200b\u200c\u200d\ufeff]/g, '').split(',').map((s) => s.trim()).filter(Boolean).map((s) => SAME_SECTOR[s.toLowerCase()] ?? s))];

// ---------- Places ----------
const COUNTRY = { usa: 'United States', us: 'United States', 'united states of america': 'United States', uk: 'United Kingdom', england: 'United Kingdom', scotland: 'United Kingdom', uae: 'United Arab Emirates', czechia: 'Czech Republic', korea: 'South Korea', 'republic of korea': 'South Korea', 'the netherlands': 'Netherlands', turkiye: 'Turkey' };
const REGIONS = {
  'North America': ['United States', 'Canada', 'Bermuda', 'Cayman Islands'],
  Europe: 'United Kingdom,Germany,France,Netherlands,Sweden,Spain,Italy,Switzerland,Finland,Belgium,Denmark,Ireland,Poland,Austria,Czech Republic,Norway,Lithuania,Estonia,Ukraine,Portugal,Luxembourg,Hungary,Romania,Iceland,Bulgaria,Slovenia,Latvia,Greece,Croatia,Slovakia,Malta,Cyprus,Serbia,Liechtenstein,Monaco'.split(','),
  India: ['India'],
  'Asia-Pacific': 'China,Singapore,Australia,Japan,South Korea,Hong Kong,New Zealand,Taiwan,Indonesia,Vietnam,Thailand,Malaysia,Philippines,Pakistan,Bangladesh'.split(','),
  'Middle East and Africa': 'Israel,United Arab Emirates,Turkey,Saudi Arabia,Egypt,Nigeria,Kenya,South Africa,Jordan,Qatar,Bahrain,Kuwait,Morocco,Ghana'.split(','),
  'Latin America': 'Brazil,Mexico,Argentina,Colombia,Chile,Peru,Uruguay'.split(','),
};
export function cleanPlace(hq) {
  const parts = String(hq ?? '').split(',').map((part) => part.trim()).filter(Boolean);
  if (!parts.length) return { city: '', state: '', country: '', region: '' };
  const last = parts.at(-1), country = COUNTRY[plain(last)] ?? last;
  const city = parts.length > 1 || country === last ? parts[0] : '';
  return { city: city === country && parts.length === 1 && country !== 'Singapore' ? '' : city, state: parts.length > 2 ? parts.at(-2) : '', country, region: Object.keys(REGIONS).find((region) => REGIONS[region].includes(country)) ?? '' };
}

// ---------- Money ----------
const CODE = { $: 'USD', '€': 'EUR', '£': 'GBP' };
/** usdFor: from createRates. Returns whole dollars, or null when the amount or the currency is not known. */
export function toUsd(text, date, usdFor) {
  const amount = findAmounts(String(text ?? '').replace(/\+$/, ''))[0];
  if (!amount?.value) return null;
  const rate = usdFor(CODE[amount.currency] ?? amount.currency, date);
  return rate ? Math.round(amount.value * rate) : null;
}

export function shortUsd(value) {
  if (value === null || value === undefined) return '';
  for (const [size, letter] of [[1e9, 'B'], [1e6, 'M'], [1e3, 'K']]) {
    const n = value / size;
    if (n >= 0.9995) return `$${n >= 100 ? Math.round(n) : Math.round(n * 10) / 10}${letter}`;
  }
  return `$${Math.round(value)}`;
}

export function median(values) {
  const sorted = [...values].sort((a, b) => a - b), middle = sorted.length >> 1;
  return !sorted.length ? null : sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

/** The website's host without "www.", or the company name when there is no website. */
export function companyKey(raise) {
  try { return new URL(raise.website).hostname.replace(/^www\./, '').toLowerCase(); } catch { return nameKey(raise.name); }
}

/** One raise ready for counting. firmOf: investor name -> { id, name } from your investor list. */
export function prepare(raise, { usdFor, firmOf }) {
  const place = cleanPlace(raise.hq);
  return {
    ...raise, ...place, stage: cleanRound(raise.round), sectors: cleanSectors(raise.sector), usd: raise.filing?.sold && !raise.amount ? raise.filing.sold : toUsd(raise.amount, raise.date, usdFor),
    company: companyKey(raise), backers: [...new Map((raise.investors ?? []).map((name) => { const firm = firmOf(name); return [firm.id, { ...firm, asWritten: name }]; })).values()],
  };
}

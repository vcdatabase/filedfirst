// Compares company and investor names without guessing.
const SUFFIX = /\b(incorporated|inc|llc|l l c|ltd|limited|corp|corporation|co|company|plc|pbc|gmbh|ag|se|sa|sas|srl|bv|b v|ab|as|oy|aps|lp|llp|l p|pte|pty|pvt|private limited|holdings?)$/;
const GENERIC = new Set(('technologies technology tech solutions software systems labs lab therapeutics biotechnologies biotech bio biosciences pharma pharmaceuticals medical ' +
  'health healthcare robotics security financial insurance energy global group international studios studio games digital media ai data cloud business services networks').split(' '));
export const FIRM_WORDS = /\b(ventures?|capital|partners?|funds?|vc|investments?|investors?|holdings|equity|angels?|accelerator|combinator|bank|group|associates|management|seed|labs|family office|foundation|growth)\b/i;

export const plain = (text) => String(text ?? '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/&/g, ' and ').replace(/['’`]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();

/** "BlackCat Bio, Inc." and "Blackcat Bio" give the same key. */
export function nameKey(name) {
  let key = plain(String(name ?? '').replace(/\([^)]*\)/g, ' ')).replace(/^the /, '');
  for (let before; before !== key; ) {
    before = key;
    if (key.includes(' ')) key = key.replace(SUFFIX, '').trim();
  }
  return key;
}

/** "vinny solutions" gives "vinny". Only good enough together with a second proof. */
export function shortKey(name) {
  const words = nameKey(name).split(' ');
  while (words.length > 1 && GENERIC.has(words.at(-1))) words.pop();
  return words.join(' ');
}

export const withoutSuffix = (name) => {
  let text = String(name).trim();
  for (let before; before !== text; ) {
    before = text;
    text = text.replace(/[\s,]+(inc|llc|l\.l\.c|ltd|limited|corp|corporation|plc|pbc|gmbh|pte|pty|lp|l\.p|llp|co)\.?$/i, '').trim();
  }
  return text || String(name).trim();
};

const FORMS = { limited: 'ltd', incorporated: 'inc', corporation: 'corp', company: 'co' };
/** "Pinakes Limited" and "Pinakes Ltd" are the same legal name; "Pinakes Inc" is not. */
export const legalKey = (text) => plain(text).replace(/\b(limited|incorporated|corporation|company)\b/g, (word) => FORMS[word]);

const lastWord = (name) => nameKey(name).split(' ').at(-1);
/** Web addresses a company with this name could have, most likely first. */
export function domainGuesses(name, endings) {
  const words = nameKey(name).split(' ');
  const full = words.join(''), short = shortKey(name).split(' ').join('');
  const stems = [full, short];
  if (/^technolog/.test(lastWord(name))) stems.push(short + 'tech');
  if (/^therapeutic/.test(lastWord(name))) stems.push(short + 'tx', short + 'bio');
  if (words.length > 1) stems.push(words.join('-'));
  const found = [];
  if (words.length > 1 && words.at(-1).length > 2) found.push(`${words.slice(0, -1).join('')}.${words.at(-1)}`); // deployable.energy
  for (const stem of new Set(stems)) if (stem.length > 2) for (const ending of endings) found.push(`${stem}.${ending}`);
  for (const stem of new Set([full, short])) if (stem.length > 2) found.push(`get${stem}.com`, `${stem}hq.com`, `try${stem}.com`);
  return [...new Set(found)];
}

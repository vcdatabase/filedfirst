// Turns a web page into plain lines, links and labels.
import { Parser } from 'htmlparser2';

const SKIP = new Set(['script', 'style', 'noscript', 'svg', 'template', 'iframe', 'select', 'button']);
const CHROME = new Set(['nav', 'footer', 'aside', 'header', 'form']);
const BLOCK = new Set(('p div section article main header footer nav aside ul ol li table tr td th h1 h2 h3 h4 h5 h6 br hr blockquote pre figure figcaption address dl dt dd form title').split(' '));
const tidy = (text) => text.replace(/[\s\u00a0\u200b]+/g, ' ').trim();

export function readHtml(source, base = 'https://example.com') {
  const page = { title: '', meta: {}, data: [], lines: [], links: [], images: [], headings: [] };
  const open = [];
  let line = '', skip = 0, chrome = 0, script = null, titleOpen = false, link = null, heading = null;
  const endLine = () => {
    const text = tidy(line);
    if (text) page.lines.push({ text, chrome: chrome > 0 });
    line = '';
  };
  const parser = new Parser({
    onopentag(name, attributes) {
      open.push(name);
      if (name === 'script' && /ld\+json/i.test(attributes.type ?? '')) script = '';
      if (SKIP.has(name)) skip++;
      if (BLOCK.has(name)) endLine();
      if (CHROME.has(name)) chrome++;
      if (name === 'title' && open.includes('head')) titleOpen = true;
      if (name === 'meta') {
        const key = (attributes.property || attributes.name || '').toLowerCase();
        if (key && attributes.content && !(key in page.meta)) page.meta[key] = tidy(attributes.content);
      }
      if (name === 'time' && attributes.datetime && !page.meta.time) page.meta.time = attributes.datetime;
      if (name === 'img' && attributes.alt) page.images.push(tidy(attributes.alt));
      if (name === 'a' && attributes.href) link = { href: attributes.href, text: '', heading: '', chrome: chrome > 0 };
      if (/^h[1-4]$/.test(name)) heading = { level: Number(name[1]), text: '' };
    },
    ontext(text) {
      if (script !== null) script += text;
      if (titleOpen) page.title += text;
      if (skip || titleOpen) return;
      line += text;
      if (link) link.text += text;
      if (heading) heading.text += text;
      if (heading && link) link.heading += text;
    },
    onclosetag(name) {
      open.pop();
      if (name === 'script' && script !== null) {
        try { page.data.push(...[JSON.parse(script)].flat().flatMap((item) => item?.['@graph'] ?? item)); } catch { /* broken data is ignored */ }
        script = null;
      }
      if (name === 'title') titleOpen = false;
      if (SKIP.has(name)) skip--;
      if (BLOCK.has(name)) {
        endLine();
        if (link) link.text += ' ';
      }
      if (CHROME.has(name)) chrome--;
      if (name === 'a' && link) {
        try {
          const url = realLink(new URL(link.href, base));
          if (/^https?:$/.test(url.protocol)) page.links.push({ url: url.href, text: tidy(link.text), heading: tidy(link.heading), chrome: link.chrome });
        } catch { /* not a web address */ }
        link = null;
      }
      if (/^h[1-4]$/.test(name) && heading) {
        page.headings.push({ level: heading.level, text: tidy(heading.text) });
        heading = null;
      }
    },
  }, { decodeEntities: true, lowerCaseTags: true });
  parser.write(source);
  parser.end();
  endLine();
  page.title = tidy(page.title);
  return page;
}

/** Press release sites wrap links in a counter. The real address is inside it. */
function realLink(url) {
  if (/(^|\.)prnewswire\.com$/.test(url.hostname) && url.pathname === '/c/link/' && url.searchParams.get('u')) return new URL(url.searchParams.get('u'));
  if (/globenewswire\.com$/.test(url.hostname) && url.pathname.startsWith('/Tracker') && url.searchParams.get('u')) return new URL(url.searchParams.get('u'));
  return url;
}

export const pageText = (page) => page.lines.map((line) => line.text).join('\n');

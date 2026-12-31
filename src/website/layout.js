// The frame around every page: head, header, footer, structured data.
import { esc } from './parts.js';

export const LOGO = '<svg viewBox="0 0 32 32" width="32" height="32" aria-hidden="true"><path d="M2 8a3 3 0 0 1 3-3h7.2a3 3 0 0 1 2.3 1.1L16.6 9H27a3 3 0 0 1 3 3v13a3 3 0 0 1-3 3H5a3 3 0 0 1-3-3z" fill="#5fd6cf"/><path d="M2 13h28v12a3 3 0 0 1-3 3H5a3 3 0 0 1-3-3z" fill="#0b6e7c"/><path d="m10.5 20 3.8 3.8 7.4-7.6" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>';
// Only this site's own files may run or load. Forms may go to the email service.
const POLICY = "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; object-src 'none'; base-uri 'none'; form-action 'self' https:";
const NAV = [['this-week', 'This week'], ['raises', 'New raises'], ['investors', 'Investors'], ['markets', 'Markets'], ['places', 'Places'], ['rounds', 'Round sizes'], ['pricing', 'Pricing']];

/** What a page needs to know: where it is, and how to link to others from there. preview: links end in index.html, for hosts without folder pages. */
export function context(config, path, { preview = false, base = '' } = {}) {
  const up = base || '../'.repeat(path ? path.split('/').length : 0) || './', tail = preview ? 'index.html' : '';
  return {
    config, path, preview, up, url: `${config.url}/${path ? `${path}/` : ''}`, file: (name) => up + name,
    to: (target) => { const [page, hash = ''] = target.split('#'); return `${up}${page ? `${page}/` : ''}${tail}${hash && `#${hash}`}`; },
    /** Our own sister sites and the shop get a tag, so the owner can see what brings sales. */
    tag: (url, medium) => `${url}${url.includes('?') ? '&' : '?'}utm_source=filedfirst&utm_medium=${medium}&utm_campaign=site`,
    sample: (market) => `mailto:${config.email}?subject=${encodeURIComponent(`Free list${market ? `: ${market}` : ''}`)}&body=${encodeURIComponent(`Hi ${config.owner.split(' ')[0]},\n\nPlease send me the next free list.\n\nMarket: ${market}\nPlaces: \nRounds: \nWhat I would use it for: \n`)}`,
  };
}

export function layout(ctx, { title, description, body, data = [], index = true, type = 'website', wide = false, image = 'social.png' }) {
  const { config } = ctx, here = ctx.path.split('/')[0], home = ctx.path === '';
  const graph = [...(home ? [{ '@type': 'WebSite', '@id': `${config.url}/#site`, name: config.name, alternateName: 'Filed First', url: `${config.url}/`, potentialAction: { '@type': 'SearchAction', target: `${config.url}/search/?q={search_term_string}`, 'query-input': 'required name=search_term_string' } }, { '@type': 'Organization', '@id': `${config.url}/#org`, name: config.name, url: `${config.url}/`, logo: `${config.url}/logo-512.png`, email: config.email, founder: { '@type': 'Person', name: config.owner } }] : []), ...data];
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
${ctx.preview ? '' : `<meta http-equiv="Content-Security-Policy" content="${POLICY}">\n`}<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
${ctx.preview ? `<meta name="claude:search" content="${esc(description)}">\n` : ''}<meta name="description" content="${esc(description)}">
${index ? `<link rel="canonical" href="${esc(ctx.url)}">` : '<meta name="robots" content="noindex, follow">'}
${home && config.googleCode ? `<meta name="google-site-verification" content="${esc(config.googleCode)}">\n` : ''}<meta property="og:site_name" content="${esc(config.name)}">
<meta property="og:type" content="${type}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${esc(ctx.url)}">
<meta property="og:image" content="${config.url}/${image}">
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#07363f">
<link rel="icon" href="${ctx.file('favicon.svg')}" type="image/svg+xml">
<link rel="icon" href="${ctx.file('favicon-32.png')}" type="image/png" sizes="32x32">
<link rel="apple-touch-icon" href="${ctx.file('apple-touch-icon.png')}">
<link rel="alternate" type="application/rss+xml" title="${esc(config.name)}: new raises" href="${ctx.file('feed.xml')}">
<link rel="preload" href="${ctx.file('geist.woff2')}" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="${ctx.file(`style.css?v=${config.version}`)}">
${graph.length ? `<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@graph': graph }).replace(/</g, '\\u003c')}</script>` : ''}
</head>
<body>
<a class="skip" href="#main">Skip to content</a>
<header class="top"><div class="wrap">
<a class="brand" href="${ctx.to('')}">${LOGO}<span>${esc(config.name)}</span></a>
<button class="menu" aria-expanded="false" aria-controls="nav">Menu</button>
<nav id="nav" aria-label="Main">${NAV.map(([path, text]) => `<a href="${ctx.to(path)}"${here === path ? ' aria-current="page"' : ''}>${text}</a>`).join('')}<a class="free" href="${ctx.to('pricing')}">Get a free list</a></nav>
<form class="find" action="${ctx.to('search')}" role="search"><label class="sr" for="find">Search companies, markets and investors</label><input id="find" name="q" type="search" placeholder="Search" autocomplete="off"><kbd aria-hidden="true">/</kbd></form>
</div></header>
<main id="main"${wide ? '' : ' class="wrap"'}>
${body}
</main>
<footer><div class="wrap">
<div class="cols">
<div><a class="brand" href="${ctx.to('')}">${LOGO}<span>${esc(config.name)}</span></a><p>Startup raises, straight from the filing. Made by ${esc(config.owner)} in India.</p></div>
<div><h2>Explore</h2><a href="${ctx.to('this-week')}">Funded this week</a><a href="${ctx.to('raises')}">New raises</a><a href="${ctx.to('not-announced')}">Not announced</a><a href="${ctx.to('announced')}">Announced raises</a><a href="${ctx.to('markets')}">Markets</a><a href="${ctx.to('places')}">Places</a><a href="${ctx.to('rounds')}">Round sizes</a><a href="${ctx.to('investors')}">Most active investors</a><a href="${ctx.to('reports/startup-funding-2026')}">Startup funding in 2026</a></div>
<div><h2>Tools and guides</h2><a href="${ctx.to('for/recruiters')}">Leads for recruiters</a><a href="${ctx.to('for/agencies')}">Leads for agencies</a><a href="${ctx.to('round-size-checker')}">Round size checker</a><a href="${esc(ctx.tag('https://vclistnetwork.com/find-my-investors/', 'footer'))}">Find my investors</a><a href="${ctx.to('guides/how-to-find-recently-funded-startups')}">Find funded startups</a><a href="${ctx.to('guides/what-is-sec-form-d')}">What is Form D?</a><a href="${ctx.to('guides/how-to-contact-a-startup-that-just-raised')}">Write to a startup that just raised</a></div>
<div><h2>${esc(config.name)}</h2><a href="${ctx.to('pricing')}">Pricing</a><a href="${ctx.to('about')}">How we check</a><a href="${ctx.to('privacy')}">Privacy</a><a href="${ctx.to('terms')}">Terms</a><a href="mailto:${esc(config.email)}">Contact</a><a href="${ctx.file('feed.xml')}">RSS feed</a></div>
<div><h2>More data</h2><a href="${esc(ctx.tag('https://projectstartups.com/', 'footer'))}">ProjectStartups: funded startups</a><a href="${esc(ctx.tag('https://vclistnetwork.com/', 'footer'))}">VCListNetwork: investor lists</a></div>
</div>
<p class="small">Filings come from <a href="https://www.sec.gov/search-filings">SEC EDGAR</a>. ${esc(config.name)} is not connected to the SEC. Nothing here is investment advice.</p>
</div></footer>
<script src="${ctx.file(`site.js?v=${config.version}`)}" data-root="${ctx.up}" data-tail="${ctx.preview ? 'index.html' : ''}" defer></script>
</body>
</html>
`;
}

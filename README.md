# FiledFirst

The website [FiledFirst](https://vcdatabase.github.io/filedfirst/) shows startups that just raised money. It reads new SEC Form D filings every night, leaves out funds and property deals, and looks for an announcement in the news. No AI model and no paid service is used.

## Put it online, and update it

1. **Settings > Pages > Source: GitHub Actions.** The first run waits for this click.
2. To update the project, upload one file called `filedfirst.zip` (**Add file > Upload files**). The workflow unpacks it, tests it and publishes the website. The filings collected in the meantime stay.
3. You can also change a single file here on GitHub. That publishes the website too.

Every night at 04:17 UTC the workflow reads new filings and publishes again. What it does is in `ci/action.yml`.

GitHub Pages is free for tests, but [its rules](https://docs.github.com/pages/getting-started-with-github-pages/github-pages-limits) don't allow running an online business on it. Before you sell, connect this repository to Cloudflare Pages: build command `npm run build`, output folder `dist`. Then change `url` and `host` in `site.config.json`, and `SITE` in `src/admin/links.js`.

## Change something

| What | Where |
|---|---|
| Prices, payment links, sign-up form, email | `site.config.json`. With a link in `weeklyUrl` or `teamUrl`, the pricing page shows "Subscribe" |
| Proof for Google Search Console | `googleCode` in `site.config.json` |
| Texts and guides | `src/website/text-pages.js` |
| Colours and layout | `site-assets/style.css` |
| A raise that is wrong | Its line in `store/filings.jsonl`. Set `"answer":"NO"` to hide it, and add `"checked":true` so that nobody changes it again |
| Round sizes, markets, places, investors | `node src/insights.js <private folder> <folder of projectstartups.com>`, after each monthly import |

## Work on it

Node 20.19 or newer.

```
npm ci
npm test
npm run build      the website, in dist/
npm start 3        read the last 3 days on your own computer
npm run zip        everything in the last commit as one file, for the upload above
```

`src/scrape.js` reads filings, news and websites. `src/verdict.js` holds the rules that decide what a startup raise is. `src/website/` makes the pages. `src/admin/` is the private panel: `npm run build:panel` makes it for a private page in Claude, and `npm run admin` opens it on your own computer.

## What never goes into this repository

The panel's data (customers, sales, investor contacts, the private key) is kept in the panel only. The nightly results in `store/panel/` are locked with `panel-key.json`, and only the panel can open them. `store/insights.json` holds counts and the largest raises, not the full list.

The font is Archivo, under the licence in `site-assets/archivo-license.txt`.

# Content engine

Part of [AEO Web Alterego](../README.md). PD-only, local. It downloads homelane.com and designcafe.com end to end, then turns them into material for writing new AEO-first pages:
- **A searchable database:** `data/content.db`, with every page, section, question, stated number, studio, link and sitemap entry. Search it with `node query.mjs`.
- **Context packs:** `packs/`, one Markdown file per topic or city we'd write pages for.
- **Site structure:** `site-structure.html`, covering each site's sitemap schema and how its pages are distributed.
- **Report:** `report.html`, an audit comparing the two sites.

The issues found are written up in [`../website-issues.html`](../website-issues.html).

**Scope: each site's primary pages only.** The crawler starts from each site's robots.txt and sitemaps, then follows links on the site's own hosts. Each site rules out its landing and paid pages in its own robots.txt, so the crawler leaves those out:
- **homelane.com:** `/p/*`, `/cityLanding`, `/consultation/standard`.
- **designcafe.com:** `/p/`, `/bangalore/`, `/mumbai/`, `/home-interior-designs*`, `/native/` and others.

It also drops any page that is marked `noindex`, points its canonical at another page, or that HomeLane flags `blockPageFromCrawling`. Sub-domains (`super.`, `customer.`, `blog-stage.`) are counted but not crawled. Every URL left out is listed with its reason in `excluded.csv`.

**First crawl (14 Oct 2026):**

| | homelane.com | designcafe.com |
|---|---|---|
| Pages in scope | 3,894 | 3,471 |
| Words | 6.0 million | 4.1 million |
| Questions and answers | about 21,000 | about 12,000 |

The crawl took 33 minutes and saves 0.76 GB in all. No fetch broke a robots.txt rule.

## Run it

```bash
cd "$HOME/Downloads/Protos/AEO Web Alterego/content-engine"
npm install
npm run all
```

`npm run all` crawls both sites (about 30 minutes), then runs `npm run build`. The build takes about 7 minutes: `extract`, then `report`, `db`, `packs` and `structure`. To rebuild everything from the saved crawl without fetching anything, run `npm run build` on its own.

| Command | Does |
|---|---|
| `node crawl.mjs` | Downloads both sites. A re-run reuses pages fetched in the last 24 hours, so an interrupted crawl picks up where it stopped. |
| `node crawl.mjs --refresh` | Fetches everything again. It asks the server whether each page has changed, so unchanged pages cost little. |
| `node crawl.mjs --site designcafe --max 50` | One site, first 50 pages: a quick trial. |
| `node extract.mjs` | Rebuilds every output from the saved HTML. Fetches nothing. |
| `node report.mjs` | Writes `report.html`, an internal comparison of the two sites. |
| `npm run db` | Builds `data/content.db` from the extracted files (about 20 s). |
| `npm run packs` | Writes `packs/` from the database (a few seconds). |
| `npm run structure` | Writes `site-structure.html` from the database. |

**Pace:** the crawler runs three requests at a time per site, with a short pause after each. It retries politely on 429 and 5xx responses. It identifies itself as `HL-Content-Inventory/1.0` and never pretends to be a browser. If a site starts blocking it, stop and ask; don't work around the block.

## What you get

Everything is in `data/<site>/` (`homelane`, `designcafe`). It is regenerable and kept out of git.

| File | What |
|---|---|
| `md/<path>.md` | Each page's main content as Markdown, with front matter (URL, title, type, H1, breadcrumb, dates, author, word count). The header, menus, footer and pop-ups are removed. |
| `pages.csv`, `pages.jsonl` | One row per page: type, template, in or out of scope (and why), title, description, H1s, headings, words, words not repeated elsewhere, FAQs, schema types, rating, dates, author, clicks from home, links in, images, sitemap entry. |
| `faqs.jsonl` | Every question and answer: from FAQ schema (with whether the question is visible on the page), and from headings that end in "?". |
| `claims.jsonl` | Sentences stating studios, cities, homes delivered, designers, warranty years, delivery days or a price. Useful for finding where a site contradicts itself. |
| `places.jsonl` | Studios and offices from LocalBusiness schema: address, phone, hours, coordinates. |
| `jsonld.jsonl` | Every page's structured data, exactly as published. |
| `links.csv` | Links inside page content: from, to, anchor text. |
| `sitewide-links.csv` | Header, menu and footer links, with how many pages carry them. |
| `external-links.csv` | Links from page content to other sites. |
| `images.csv` | Content images with their alt text. |
| `structure.json`, `tree.md` | The URL tree, page types, templates, and the header and footer menus. |
| `sitemaps/`, `sitemap.jsonl`, `sitemap-audit.csv` | The sitemaps as published, parsed, and each entry checked against what it actually led to. |
| `excluded.csv` | Every URL left out, and why. |
| `shared-blocks.md` | Paragraphs repeated across many pages, such as template text. |
| `raw/` | Each page's HTML, gzipped: the source for everything above. |
| `fetch.jsonl`, `discovered.jsonl`, `crawl.json`, `robots.txt` | The crawl's own records: status, redirects and timing for every fetch. |

## Use it

**Search both sites** (`node --no-warnings query.mjs …`, or `npm run query -- …`):

```bash
node --no-warnings query.mjs "mumbai society rules"
node --no-warnings query.mjs "warranty" --faq
node --no-warnings query.mjs "kitchen" --site designcafe --type article --limit 20
node --no-warnings query.mjs "2bhk cost" --city mumbai
node --no-warnings query.mjs --sql "SELECT type, count(*) FROM pages WHERE status = 'in scope' GROUP BY 1"
```

How searches behave:
- Plain words must all appear, and stemming applies: "kitchens" finds "kitchen".
- Quotes, `OR`, `NOT` and brackets work as in SQLite FTS5.
- You can also open the database in any SQLite tool.

**The database** (`data/content.db`, about 300 MB, git-ignored):

| Table | What |
|---|---|
| `pages` | One row per page: type, template, scope, title, words, dates, depth, links in, city, and room, intent and home-size tags. |
| `chunks` | Every page cut at its H2 headings, with long sections cut again. This is the unit to quote or reuse. Each chunk is tagged with rooms, intents, home sizes and cities. `chunks_fts` searches them. |
| `faqs` | Every question and answer. `q_folded` groups questions that differ only by place or brand. `banner` marks repeated call-to-action headings. `faqs_fts` searches them. |
| `claims` | Sentences that state a count, warranty, delivery days or a price. |
| `studios` | Studio and office entries from structured data, with a city. |
| `sitemap` | Every sitemap entry and what it led to. |
| `links`, `external_links`, `images`, `cities` | As named. |

Tags come from `taxonomy.json`: rooms, intents (cost, timeline, process, materials, warranty, payments and others), home sizes and city aliases. Edit it, then run `npm run db`.

**Context packs** (`packs/`, tracked). There is one Markdown file per topic or city, each about 50 KB. Each pack holds:
- the questions people ask, with each brand's answer;
- the numbers each site states, with conflicts flagged;
- the section headings pages on the topic use;
- the best passages, with the two brands in turn;
- the source pages.

The topics and their searches are in `packs.json`. Cities get a pack once they have enough pages; regions such as Mumbai with Thane and Navi Mumbai are defined there too.

There are also three cross-cutting files:
- `_brand-facts.md`: every count each site states, plus studio phones and hours.
- `_studios.md`: every studio entry, by city.
- `_question-bank.md`: the most asked questions, and the ones both brands answer.

To use a pack, read it, or paste it into Claude with a brief. The numbers in packs are as the sites state them, not approved facts.

## Changing what counts

`sites.json` holds each site's hosts, start pages, skip patterns, the "chrome" selectors that are removed before content is converted to Markdown, and the URL rules that give each page a type. After changing it:
- **Chrome or type rules:** re-run `node extract.mjs`.
- **Skip patterns or start pages:** re-run `node crawl.mjs`.

The report lists pages with no type yet, so new sections show up there.

## Files

```
content-engine/
├── sites.json     what to crawl, what to skip, what is chrome, page types
├── lib.mjs        URL normalising, robots.txt rules, sitemap parsing, file helpers
├── crawl.mjs      downloads robots.txt, sitemaps and pages
├── extract.mjs    content, structure and audits from the saved HTML
├── report.mjs     report.html
├── taxonomy.json  tags for rooms, intents, home sizes; city aliases
├── db.mjs         data/content.db
├── query.mjs      search both sites, or run SQL
├── packs.json     the topic packs and regions
├── packs.mjs      packs/
├── structure.mjs  site-structure.html
├── packs/         [generated, tracked] context packs
├── site-structure.html  [generated, tracked]
└── data/          [generated, not tracked] one folder a site, plus content.db
```

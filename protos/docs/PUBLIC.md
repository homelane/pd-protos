# What this public copy leaves out (the root of Protos)

This covers the top-level files and folders that are not products: `tools/`, `docs/`, `containers/`, `ER.html`, `SPECS.html`, `README.md`, `package.json`, `.gitignore` and `.dockerignore`. Each product folder has its own `PUBLIC.md`.

## Removed
- LinkedIn drafts and their images (`docs/linkedin/`).
- The cleanup audit of November 2026 (an internal working list).
- The catalogue transformation plan and its source profiles (`docs/catalogue-transformation/`): it held figures from HomeLane's real books.
- The catalogue rules and engines write-up (Markdown and PDF), marked confidential: it held cost rates, markups, margins and discount rules.
- The catalogue best-practice review and the sync audit: internal reviews that quoted margins, price rules and SKU prices.
- Screenshots of the catalogue and storefront that showed SKU prices, offer rules and usage counts.
- A local-only prototype that never goes public, and every mention of it.

## Blanked or reworded
- `README.md`: a real customer ID swapped for a synthetic one, the margin policy figures, the daily delay cost and a monthly customer count removed, and links to removed docs taken out.
- `SPECS.html`: quote and unit price figures shown as "₹…", and the pricing multiplier left unnamed.
- `ER.html`: the margin policy figures taken out of a table description.
- `tools/release/backlog.json`: quote totals taken out of two backlog titles, and local home paths shortened.

## Kept
- The tools, release gate, checks, journeys (synthetic test customers and invented staff initials), container files and the product index.
- The budget-fit rule (at most min(₹50,000, 5%) over a budget) and general budget examples.
- Code that formats or checks prices works on whatever catalogue is loaded, and holds no price itself.

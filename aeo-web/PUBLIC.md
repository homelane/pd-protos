# What this public copy leaves out

- The gated estimate data is gone. `web/src/server/gated/rates.json` and `designs.json` are empty placeholders (the real per-room rate card and the priced SpaceCraft designs are removed), and `spacecraft-projects.raw.json` (the raw priced capture) is deleted. The estimate endpoint and `/internal` still run, but have no designs to price from.
- `scripts/spacecraft-estimates.mjs` keeps its logic, but its fallback discount and design-fee figures are set to 0.
- Tests that read real gated values skip when the placeholders are empty. The test that checked the price policy's figures is removed.
- Discount, design-fee and margin figures are taken out of the README, PLAN, SPEC, CHANGELOG and TESTS docs.
- `docs/prd-website.md` is deleted (marked confidential).
- `website-issues.html` and `content-engine/site-structure.html` are deleted (marked internal). Docs that link to them point to files not in this copy.
- No test leads, events or `.data` folder, no keys and no `.env`. The crawl database (`content-engine/data/`) isn't included.
- What stays: published price ranges quoted from homelane.com and designcafe.com, each with its source page; the content packs, which quote those public sites; public studio addresses and phone numbers; made-up reviewers and stories; synthetic phone numbers in tests.
- PLAN.md (the internal plan with its critique of the live site) is left out.

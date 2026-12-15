# What this public copy leaves out

- No data: the Nucleus config dump, the module snapshot, construction and deconstruction files, Claude readings, utilisation and the principles page (`.data/`, `docs/construction-principles.html`) are not included.
- No access list (`access.txt`) and no password; the Vercel build reads them at build time only.
- The README, SPEC and the construction one-pager have their figures taken out: module counts, quote and home counts by module, utilisation levels, QC pass and error counts, trial spend.
- `scripts/utilisation.sql` holds the queries only, no results.
- Tests use made-up emails and figures.

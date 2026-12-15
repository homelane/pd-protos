# What this public copy leaves out

- No data: quotes, the simulation cube, SAP stock, Nucleus prices and costs, DesignCafe's workbooks, the category team's files, scenarios, choices and pictures (`.data/`) are not included. The SQL in `scripts/` holds the queries only, no results.
- The saved showcase page (`docs/atom-showcase.html`) is removed.
- The README, SPEC and loop notes have their figures taken out: homes and quote counts, order values and room budget splits, material costs and margins, markups, stock values, item and module counts from real use, and findings built on them.
- The margin floor and target defaults are blanked (0), marked "value removed for the public copy"; a person sets them on the page.
- Hard-coded markup and city-multiple findings in the pricing principles are removed.
- Tests that pinned real results now check shape only; unit tests use made-up figures.

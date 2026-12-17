# What this public copy leaves out

- The parsed sample quotes (`server/data/seed/quotes/`) are not included; `npm run seed` rebuilds them from quote PDFs you supply. Tests that read them need that step.
- Customer IDs in the mock backend, docs and tests are synthetic (Ben-T-30200000NN); real ones were replaced.
- Customer names from the sample quotes are replaced with "Sample B" / "Sample C".
- Exact quote totals are taken out of the docs and tests; tests check only that a total is present.
- The T&C rules (the woodwork threshold, the delay penalty, payment stages) stay, as printed on HomeLane's quote T&Cs.
- The quote-parser tests and the name-search test need the seed quotes, which this copy leaves out, so they fail here.

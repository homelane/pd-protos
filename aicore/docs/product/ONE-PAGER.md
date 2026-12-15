# AICore: one-pager

> PD's working prototype, a private side project on this Mac. Not HomeLane's system or a HomeLane document. Status: active, 16 features built, 1 partial, 0 planned (from SPEC.html, 21 Oct 2026).

## The business case
- **The problem today.** A home's story is spread across apps that each keep their own shape. The brief sits in SpaceCraft's samples, Homebook's events and a saved home's copy, and they disagreed (15 Oct 2026). A design lives in SpaceCraft as canvas state; Homebook gets a priced copy; Timeline a quote. "Which homes are over budget, in which styles, from which meeting" means reading five apps by hand; an AI cannot answer it at all.
- **What it costs.** Not measured in rupees. What the first run found is measured (15 Oct 2026, from the store): Homebook's merge of brief updates loses which meeting said what; saved designs recorded no catalogue release, so their prices could not be explained; most saved quotes were below today's price, by up to ₹….
- **Why now.** PD asked for it on 15 Oct 2026, after the apps proved too far apart to query together. Consolidation came first, the single design engine after (PD, 15 Oct 2026).
- **The value if it works.** One place to ask any question across the journey; one Brief and one Design record the apps share; every saved design repriced on today's catalogue with the reason. Measured by: a re-run that changes nothing, and engine prices matching SpaceCraft's Send to the rupee (the release gate checks this).

## What it is
One structured database (PGlite, Postgres in-process) and the pipeline that fills it, read-only, from the other prototypes. It never writes back to any app (PD, 15 Oct 2026). No server, no port.

- **Reads nine sources:** the catalogue release, Homebook, SpaceCraft's samples, plans and saved homes (v3 and v4), the design engine, Timeline, the website and SKU Creator.
- **Keeps every version once,** with provenance on every row, and drops phone numbers, emails and payment ids on the way in.
- **Works out the current brief** per customer from every capture, naming the capture behind each field, never taking a white style or finish.
- **Hands out Brief and Design records** (`aicore.brief.v1`, `aicore.design.v1`) in a fixed format.
- **Prices every saved design** with SpaceCraft's single design engine on today's release, and lists what moved and why (`npm run reprice`).
- **Answers questions:** read-only SQL over commented tables and views, and `npm run ask`, where Claude writes the SQL (partial).
- **Keeps up with Homebook:** `npm run sync` re-reads only changed homes; `npm run watch` follows its push stream.

## Who uses it
- **PD:** asks questions across the whole system, in SQL or plain words.
- **The single design engine:** reads a Brief record and a Design record, prices the design.
- **The release gate:** rebuilds a throwaway store and checks AICore holds each sent quote at SpaceCraft's price.
- **The apps (later):** hand each other Brief and Design records instead of their own shapes.

## How it fits
- **Reads:** Homebook sandbox (:5280) over its order API; SpaceCraft v3 and v4 homes, plans and sample briefs as files; SKU Creator's catalogue export and its API (:4100); Timeline's saved plans; the website's lead steps and page events.
- **Runs:** SpaceCraft's design engine (`SpaceCraft Alterego/engine`) to price designs.
- **Hands to:** nothing at runtime; `npm run er` and the release gate read it.

## Where it stands
- **Partial (1):** `npm run ask`. Its read-only guard is tested, but no live answer had been checked as of 16 Oct 2026 (both keys on this Mac were refused).
- **Not in the tracker but in the code:** conversation, memory and promise views over Homebook events (schema 014), and the per-unit and per-room fields that make a record price as its file (schema 015).
- **Proven:** 9 tests (schema, helpers, the no-white rule, current briefs, a re-run that changes nothing, engine price from record equals file, the read-only guard, sync on a stand-in Homebook). One Claude eval, `aicore-ask`, capped at $1. Release gate checks `aicore` and `aicore-ingest`.
- **Biggest open risk:** the plain-words query has never been checked live, and `ask.mjs` has no spend cap of its own outside the eval.

## Read more
- [PRD.md](PRD.md)
- [ER.md](ER.md)
- [TESTS.md](TESTS.md)
- [EVALS.md](EVALS.md)
- [CHANGELOG.md](CHANGELOG.md)
- [SPEC.html](../../SPEC.html)
- [README.md](../../README.md)

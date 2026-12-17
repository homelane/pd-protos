# Customer 360 Alterego

A customer 360 platform, shown on its own (PD's side project, 17 Nov 2026). Every conversation with a customer is logged and remembered as an episode. Customers who show intent get a persona built from those episodes. The people who manage a customer see that customer and no one else's. Leaders ask across everyone and get answers with sources.

Built from Homebook's conversation, memory and customer profile sections. One customer (journey 10, with 46 episodes) is copied from Homebook once; the other 2,460 are synthetic. It stands alone: no runtime link to any other project. In HomeLane's design system (Lato, Royal Blue, Crimson Day, light mode).

**What to build, for an engineer:** [docs/FLOW.html](docs/FLOW.html), also at http://127.0.0.1:5230/flow when it is running. **Product spec:** [SPEC.html](SPEC.html).

## Run it

```bash
cd "Customer 360 Alterego"
npm start          # http://127.0.0.1:5230, this machine only
npm test           # 22 tests: who sees what, the persona rule, the HomeLane design
npm run generate   # makes the synthetic book again (same seed, same book)
npm run snapshot   # copies journey 10 from Homebook's sandbox (needs it on :5280)
npm run docs       # rebuilds docs/FLOW.html
```

No install: Node's built-ins only (Node 22.13 or later). The first start makes `.data/store.json` (about 18 MB, ignored by git).

## Two access rules

| | Which customers | How much |
|---|---|---|
| Sales champ, designer, project manager | Only the ones assigned to them | Everything: persona, episodes, conversations, contact |
| Central function | Everyone | Insight: persona and episodes. No conversations, no contact |
| Admin | Everyone | Everything |

The first screen is a picker: choose a role to see what it sees. Try an ID that is not yours in "Open": the server refuses it.

## Folder map

| Path | What it is |
|---|---|
| `src/access.mjs` | The two rules. Change access here, never in a screen |
| `src/rag.mjs` | Ask: read the question, retrieve inside scope, count, answer, cite |
| `src/claude.mjs`, `src/egress.mjs` | Claude's API, the only outside call; the guard that refuses everything else |
| `src/store.mjs`, `src/memory.mjs` | The book in memory; what a customer's episodes add up to (from Homebook's memory model) |
| `src/generate.mjs`, `src/bank.mjs` | The synthetic book; journey 10 from the snapshot |
| `src/server.mjs`, `src/overview.mjs` | Five routes and the overview numbers |
| `web/` | The screens: Overview, Customers (persona, memory, conversations, ask), Ask |
| `seed/homebook-j10.json` | Journey 10, copied once from Homebook |
| `test/c360.test.mjs` | Scope, refusals, persona rule, small records, no outside requests, the design |

## Claude

Answers are written by Claude Sonnet 5.5 (`C360_MODEL` changes it) with the key in `~/.protos/claude.env`. Only the retrieved records the asker may see go out, with no contact details. With no key, or `C360_AI=off`, a question returns the matching records as a list. The page loads one thing from outside: HomeLane's typeface, Lato, from Google Fonts.

## What is simulated

Sign-in is a picker. The customers are synthetic (`Ben-T-3031…`, no names). Episodes and personas are written from a text bank; a live build has Claude read each real conversation. Search is keyword ranking; a live build adds embeddings. There is no audit log, and consent, retention and erase on request are not built: a real build with customer data needs them, with legal review.

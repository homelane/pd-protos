# CRO Experiments

Part of [Protos](../README.md). PD-only.

Product documents: [docs/product/](docs/product/) holds the one-pager (with the business case), the PRD with epics and stories, the data model, every test and agent eval, and the commits.

Research and a clickable prototype on AI-led conversion rate optimisation for homelane.com. It looks at three conversion surfaces (the page, the conversation, the agent), lists eight prototype ideas, and recommends a conversational estimator and a post-lead qualifier first.

**State:** dormant since 28 Aug 2026. Nothing links to it in code. Its ideas carried on in [AEO Web Alterego](../AEO%20Web%20Alterego/README.md) (answer-first homepage, estimator behind a phone number).

## Open it

Static HTML, no build, no server. Double-click any `.html` in Chrome. Fonts fall back to the system font offline.

## Files

| File | What it is |
|---|---|
| `ai-cro/brief.html` | "Three conversion surfaces" research brief: six patterns, A/B-testing caveats, eight candidates, what to build first, sources |
| `ai-cro/homepage.html` | "Interiors you'll love" homepage prototype: a chat estimator, an estimate panel, and five sections that reorder as the chat goes on |
| `ai-cro/architecture.html` | "The road to the studio": design rationale for the homepage. The real conversion is the studio visit; research constraints rated by strength |
| `ai-cro/hl-logo.svg` | HomeLane logo; unused (the homepage inlines its own) |

## Watch out

- The `RATES` rate card in `homepage.html` is a placeholder ("Replace before any test").
- The `STUDIO` list is invented for the demo, including staff names.
- Whatever a visitor types stays in page memory; nothing is sent anywhere.

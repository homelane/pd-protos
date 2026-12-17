# CRO Experiments: one-pager

> PD's working prototype, a private side project on this Mac. Not HomeLane's system or a HomeLane document. Status: dormant since 28 Aug 2026, 8 features built, 2 partial, 2 planned, 1 dropped (from SPEC.html, 14 Oct 2026).

## The business case
- **The problem today.** On homelane.com the two main actions are "Get Free Estimate" and "Book Free Design Session", and the price sits behind the form (research brief, 27 Aug 2026). Price is the first question a buyer has, and buyers now take it to chat assistants and AI search instead.
- **What it costs.** Not measured. The prototype has no funnel data: the brief asked for drop-off figures, a rate card and the web or mobile split, and no answer is recorded in this folder.
- **Why this approach.** The brief maps three places a conversion now happens (the page, the conversation, the agent) and finds the conversation and the agent mostly unowned. It also warns that a chat which invents a price, at a ticket in lakhs, is worse than no chat.
- **The value if it works.** More studio visits from the same traffic. The rationale names the studio visit, not the lead, as the real conversion, so the measure is studio-visit bookings per 1,000 sessions and the meeting-held rate. No lift figure is claimed: the vendor figures in the brief (2.4x to 5x over forms) are flagged as self-reported and unreliable.

## What it is
Three static HTML pages: a research brief, a homepage concept with a scripted chat estimator, and the design rationale behind it. No model, no server, nothing sent anywhere.

- **Research brief** (`ai-cro/brief.html`): six patterns with the evidence rated, why AI experiences break classic A/B tests, eight prototype candidates scored, two picked to build first.
- **Chat estimator** (`ai-cro/homepage.html`): two doors (when is your home ready, or what will it cost), chips or typed text, a work log that names real steps, a four-step meter.
- **Estimate panel**: the home with assumed values marked, a ballpark with its band, a line-by-line breakdown and "Not in this number".
- **Studio invitation and booking**: the nearest studio, a booking form kept in page memory, a booked card and the sales caller's cue card.
- **Sections that reorder**: five below-the-fold sections in six orders, following the conversation's stage.
- **Design rationale** (`ai-cro/architecture.html`): the studio visit as the conversion, research constraints rated by strength.

## Who uses it
- **PD**: reads the research and the rationale, decides what if anything to build next.
- **Website visitor (simulated)**: chats to a price range, then books a studio visit or an online session.
- **Sales caller (simulated)**: reads the cue card before the first call.

## How it fits
- Reads nothing from the other prototypes, and nothing reads it in code.
- Hands ideas, by hand, to the AEO website: answer-first pages, and the own-home estimate behind a phone number (PD, 9 Oct 2026, in the AEO plan).
- Left out of the Homebook sandbox story on purpose.

## Where it stands
- **Built (8):** the brief, the eight candidates, the chat, the panel, the invitation and booking, the cue card, the reordering sections, the rationale.
- **Partial (2):** the rate card and the studio list. Both are placeholders: the rates are not HomeLane pricing, and the studios and staff names are invented.
- **Planned (2):** the post-lead qualifier, and a test of the homepage against today's page.
- **Dropped (1):** the own-home price before any phone number, replaced in the AEO website.
- **Proven:** 15 deterministic tests (`test/cro.test.mjs`) run the page in headless Chrome: the estimator maths, the band, the reordering, text parsing, and that no page sends anything. No Claude evals: there is no model.
- **Biggest open risk:** the placeholders. Anyone shown the page could read the rates and the named callers as real. Replace both before it leaves this Mac.

## Read more
- [PRD.md](PRD.md)
- [ER.md](ER.md)
- [TESTS.md](TESTS.md)
- [EVALS.md](EVALS.md)
- [CHANGELOG.md](CHANGELOG.md)
- [SPEC.html](../../SPEC.html)
- [README.md](../../README.md)

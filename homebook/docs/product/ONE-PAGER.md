# Homebook: one-pager

> PD's working prototype, a private side project on this Mac. Not HomeLane's system or a HomeLane document. Status: active. Homebook spec: 62 features built, 3 partial, 12 planned (from SPEC.html, 10 Nov 2026). Customer app spec: 27 built, 2 partial, 15 planned (from customer-app/SPEC.html, 18 Oct 2026).

Homebook is our prototype order ledger, called Roster until 15 Oct 2026; HomeLane's real Roster is a different tool.

## The business case
- **The problem today.** A home's truth lives in "about twelve places" (the spec's estimate, not measured). The customer chases dates and dues on calls, every hand-off is a meeting, and nobody sees what each home costs. The order system records the order, not why a date moved or what the customer was told.
- **What delay costs.** HomeLane pays a penalty for each day a home is late (PD, 17 Oct 2026; the quote T&C carries the same figure). The prototype does not yet measure how many such days the ledger would save.
- **What margin leaks.** PD's margin band is held unit by unit (PD, 13 Oct 2026); today it is not visible per home. Every rate in the prototype is assumed.
- **Why this approach.** Strangler fig (PD, 9 Oct 2026): keep the OrderWise core as master of what it holds, put one append-only ledger beside it, and build every feature on the ledger.
- **The value if it works.** One record per home, seen by every screen within a second. Measures: days late against the promise, questions answered without a call, unit margin against the floor. None is measured yet; the sandbox runs only synthetic homes.

## What it is
Homebook is an event ledger (Fastify and PGlite) beside a stub of the OrderWise core, plus the apps built on it: a console for the central teams, InsitePro for field roles, HomeLane Partner for vendor firms, and a customer app. A sandbox on :5280 plays the test journeys with one clock and save points, and every Protos app uses it.

- Keeps every event of every home, append-only; a home's state is derived from its events, never stored.
- Lets each person act only through an edit layer checked by role, field group and phase; rules propose the factory, slot and vendor, a person decides.
- Costs each designed home unit by unit and shows each unit's margin against the margin floor.
- Makes the paperwork as events land, from receipts to the handover certificate.
- Plays the story for an audience: launcher, clock, save points, one-home reset.

## Who uses it
- Order desk, Control Tower, HDS, designers, community managers, planners: the console (queues, Planning, replies).
- Project manager and field roles: InsitePro. Partner firms: HomeLane Partner.
- Leadership: Overview, Analysis, Prediction, Flow, Learning, Team.
- Customer: the customer app. PD as presenter: the sandbox launcher.

## How it fits
- Website writes the lead, brief, estimate, visit and floor plan.
- SpaceCraft reads homes; writes design, quote, quote used, BOM with cut plan, papers and 3D views.
- Timeline reads quotes, homes, context and the day; writes the plan of record (`plan.set`) at booking. Its planner is bundled into the customer app.
- SKU Creator's export writes the catalogue file Homebook reads; the discount routes ask SKU Creator V2.
- Conversation Recorder is served at `/recorder`; it writes nothing yet.
- AICore reads every home and event.

## Where it stands
- Built: the ledger, rules, sandbox, console, InsitePro, vendor app, customer app, four test journeys plus journey 10.
- Partial: the launcher's story panel, `npm run play`, the Recorder on the ledger, the customer assistant on Claude.
- Planned: the factory's own actions, design QC, accept and sign with an OTP, the AI gateway.
- Proven: 259 named tests (221 model assertions, 38 ledger service tests), plus the story test and the release gate's `homebook`, `customer`, `ledger` and `pages` checks. No Claude agent evals.
- Biggest open risk: every rate, capacity and vendor is assumed, and no real OrderWise, SAP or Salesforce is connected, so cost and timing claims are not yet evidence.

## Read more
- [PRD: Homebook ledger, console and field apps](PRD-homebook.md)
- [PRD: customer app](PRD-customer-app.md)
- [Data model](ER.md), [Tests](TESTS.md), [Evals](EVALS.md), [Changelog](CHANGELOG.md)
- [Homebook spec](../../SPEC.html), [customer app spec](../../customer-app/SPEC.html), [README](../../README.md)

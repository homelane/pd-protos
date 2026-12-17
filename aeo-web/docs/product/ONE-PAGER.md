# AEO website: one-pager

> PD's working prototype, a private side project on this Mac. Not HomeLane's system or a HomeLane document. Status: active (HomeLane and DesignCafe built from one system; a password-gated Vercel build exists since 4 Nov 2026), 58 features built, 6 partial, 10 planned, 2 dropped (from SPEC.html, 26 Oct 2026).

"AU" in PD's web talk means AEO + GEO: pages AI answer engines can read, trust and cite.

## The business case
- **The problem today.** More home buyers ask an AI engine first, and engines cite pages that answer directly with facts that agree. Measured by the prototype's crawl of both live sites (14 Oct 2026):
  - The same fact differs by page: homelane.com's studio count is stated as 84, 69+ and 66+; designcafe.com states its warranty five ways. An engine that sees two numbers trusts neither.
  - The estimator hides every price behind a phone number, so engines quote other people's numbers.
  - About 780 KB of script on homelane.com's homepage; the live `llms.txt` holds titles, not facts.
  - A lead arrives as a name and a number; the designer asks again what the site already heard.
- **What it costs.** Not measured. No baseline exists yet for AI citations, AI-referred leads or lead to visit rate (PLAN.md §8, planned).
- **Why this approach.** One facts layer behind every page and its AI copies, so a fact changes once everywhere; one assistant that turns answers into a booked visit.
- **The value if it works.** Measured by: citation share on a fixed panel of customer questions; the share of leads reaching Homebook with size, tier, dates and a visit; zero price leaks per build; script before a tap (7.1 KB on 23 pages, 13 Oct 2026 check, against about 780 KB live).

## What it is
An Astro site that builds HomeLane's and DesignCafe's websites from one codebase. Every page is a list of typed blocks over one facts layer, and one assistant runs every customer tool as a conversation.

- **Answer-first pages:** 20 HomeLane and 12 DesignCafe pages, each opening with the direct answer, a reviewer and a date.
- **One facts layer:** 58 HomeLane facts (43 approved) and 41 DesignCafe facts (39 approved), each with a source, a check date and an approver.
- **AI-facing copies:** JSON-LD, a Markdown copy of every page, `llms.txt`, `/answers.json`, `/key-facts.json`.
- **Price gate:** published ranges up front; an estimate for the visitor's own rooms only after one phone step, from SpaceCraft's designs, figures kept on the server.
- **One assistant, nine tools:** estimate, plan, readiness, payments, visit, 3D and more; Claude answers other typed questions from approved facts when a key is set.
- **Leads to Homebook:** a confirmed number becomes a test home with the brief, then estimate, visit, dates and the floor plan follow.
- **Content engine:** crawls both live sites into a searchable database, an audit and context packs.

## Who uses it
- **Visitor:** reads the answer, uses the assistant, shares a number to see an estimate and book a visit.
- **AI engines and crawlers:** read the plain HTML and AI copies, and cite the page.
- **PD:** approves facts and rules, records decisions, reviews pages and leads on `/internal`.
- **Designer:** opens the home in Homebook and SpaceCraft with the brief already there.

## How it fits
- **Hands to Homebook sandbox (:5280):** a new home on phone confirm, then estimate, visit, dates and floor plan events. Reads its day.
- **Reads from SpaceCraft:** designs for the gated estimates (design engine, headless) and three traced plans for 3D, by script.
- **Read by AICore:** lead steps and page events.
- **Reads homelane.com and designcafe.com:** public pages only, by hand.

## Where it stands
- **Partial (6):** made-up reviewers, the Mumbai pilot, 15 facts unapproved, WhatsApp reminders (nothing sent), rule approvals, tier designs on plans.
- **Planned (10):** more pages and tools, production plumbing, Strapi, measurement, more stories, DesignCafe parity.
- **Proven:** 68 tests (build guard, gated data, brand parity, flow engine, estimate and gate, Vercel build); `npm run verify` builds and plays five persona journeys; one Claude eval (`aeo-ask`, $0.50 cap); release gate check `website`.
- **Biggest open risk:** no measurement baseline, so the site cannot yet be judged against homelane.com; made-up reviewers and stories must never go online.

## Read more
- [PRD.md](PRD.md)
- [ER.md](ER.md)
- [TESTS.md](TESTS.md)
- [EVALS.md](EVALS.md)
- [CHANGELOG.md](CHANGELOG.md)
- [SPEC.html](../../SPEC.html)
- [README.md](../../README.md)

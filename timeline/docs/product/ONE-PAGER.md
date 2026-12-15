# Timeline: one-pager

> PD's working prototype, a private side project on this Mac. Not HomeLane's system or a HomeLane document. Status: active, 58 features built, 1 partial, 3 planned (from SPEC.html, 16 Oct 2026).

## The business case
- **The problem today.** A family books with a move-in date in mind. The quote's T&C sets a delivery tier (45 days, 45 + 10, or an estimate, counted from All-Set-Go) and the order system has a template for the design steps before it, but nothing joins either to the move-in date. Before booking, a designer cannot say whether the date works with this quote, which item slows it, or by when the customer must book. After booking, the planner has no dated plan worked back from that day.
- **What it costs.** HomeLane pays ₹1,000 for each day a home is late (the quote T&C, as the spec cites it). In the four sample quotes, booking to move-in comes to 92 and 94 days for the two Type B homes, and 129 and 136 days for the two custom-heavy ones (computed by the prototype from real quotation PDFs). The one real 55-day order in the samples took 76 days from booking to handover (measured, from the sample's dates).
- **Why this approach.** Time comes from the work, not the price (PD, 14 Oct 2026). Every duration says where it came from, so ops can replace guesses one at a time.
- **The value if it works.** A designer can give a book-by date and the earliest real move-in at the quote meeting; the promise is never earlier than the work allows; the planner gets a plan of record the day the home books. It would be measured as days late against the promise and as promises changed after booking. Neither is measured yet: 35 of the 68 durations are assumed, waiting on ops.

## What it is
Timeline takes a move-in date and a quote, works back to the date each step has to happen by, and says whether the date can be met from today. If not, it gives the earliest date and what is pushing it out. It runs on 127.0.0.1:5190 (API) and localhost:5191 (app).

- Reads a SpaceCraft quotation PDF, the quotes SpaceCraft sent to Homebook, or a mock backend.
- Tiers every line by the quote's T&C (A, B or C) with the clause as its reason.
- Works out the programme (45, 55 or 75 days, or an exception) from the work mix, and sets the T&C tier beside it.
- Plans the task network forward and backward, with slack and the driving chain; compares 2 or 3 versions until All-Set-Go.
- Publishes the plan of record (`plan.set`, 36 task dates) to Homebook once the home books, against the agreed move-in date.

## Who uses it
- Designer: before booking, checks quotes against the move-in date and gives the customer a book-by date.
- Planner: after booking, follows the Gantt and publishes the plan of record.
- Customer: reads one printed page of dates, to-dos and payments.
- Ops: owns the durations on the Assumptions screen.

## How it fits
- Reads from Homebook's sandbox (:5280): homes, quotes SpaceCraft sent, actual dates, the agreed move-in, adopted context, the sandbox day.
- Writes to Homebook: `plan.set`, the plan of record.
- Its planner is bundled into Homebook's customer app and imported by Homebook's showcase script.
- AICore reads its saved plans; SKU Creator's Next page reads its seed quotes (lines only).

## Where it stands
- Built: parser, classifier, scheduler, programme, seven screens, Homebook link.
- Partial: catalogue notes on lines (city limits not checked).
- Planned: the real quote API, city holidays, real lead times.
- Proven: 36 named tests (engine, programme, API), the story test, and the release gate's `timeline` check. No Claude is used.
- Biggest open risk: the programme's risk numbers and crew list are assumed and set so the two Type B samples land at 55 days; one more trade moves a sample to 75. They need calibration from Homebook's planned-against-actual.

## Read more
- [PRD](PRD.md), [Data model](ER.md), [Tests](TESTS.md), [Evals](EVALS.md), [Changelog](CHANGELOG.md)
- [Spec](../../SPEC.html), [README](../../README.md), [Build plan](../../PLAN.md)

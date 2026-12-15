# Conversation Recorder: one-pager

> PD's working prototype, a private side project on this Mac. Not HomeLane's system or a HomeLane document. Status: finished demo, everything simulated; 11 features built, 2 partial, 8 planned (from SPEC.html, 14 Oct 2026).

## The business case
- **The problem today.** Customer conversations are where the brief, the promises and the changes get made. Today they are not kept as proof on the home they belong to. The Homebook sandbox plan (9 Oct 2026) lists "the Recorder stores nothing" as a gap.
- **Why it matters.** A recording is useful only if it sits on the right customer and lead. A meeting filed on the wrong lead is worse than none. So the Recorder makes the sales champ verify the customer's number by OTP before anything is recorded.
- **Why now.** Homebook's test homes already carry full transcripts (35 conversations, about 144,000 words, synthetic, on homes 02 to 04), written by scripts and filed as the Recorder's. The record is ready to receive real sessions; the Recorder is the missing front end.
- **The value if it works.** Every meeting on record, tagged to the right lead, so the designer's brief, the customer's memory and the team's promises can be traced to what was said. It would be measured as the share of meetings recorded and tagged, and the briefs confirmed from transcripts. Nothing is measured yet: no audio is captured and nothing is stored.

## What it is
One self-contained HTML file for a sales champ's or designer's phone. The champ verifies the customer's number, the customer and lead are found or created in Salesforce, the champ tags the meeting and records it on the phone or a paired NeoSapien. OTP, Salesforce, pairing, recording, upload and tagging are all simulated.

- Verifies the customer's mobile by a 4-digit OTP (demo code 1234, the same as the website and the sandbox).
- Finds an existing customer and lead, or creates new ones (simulated Salesforce).
- Tags the meeting with one of 9 types (Other asks for a description).
- Records on this phone or a paired NeoSapien, with a timer, waveform and Pause.
- Saves with a summary: customer, Customer ID, Lead ID, meeting type, device, duration.

## Who uses it
- Sales champ: verifies, tags and records each customer meeting.
- Designer: records design sessions the same way.
- Inside sales (planned): finds the website's new lead and records the first call.
- PD: plays it as screen 3 of the sandbox story.

## How it fits
- Served by Homebook's sandbox at `127.0.0.1:5280/recorder` (the file is read from this folder).
- Shares the demo code with the AEO website; `npm run doctor` checks both match.
- Writes nothing to Homebook yet. Homebook's scripts file the test homes' transcripts with source `recorder`.

## Where it stands
- Built: the four screens, mock Salesforce, simulated recording, the sandbox route.
- Partial: creating a new customer (placeholder ID format, lost on reload); the test homes' conversations on the ledger (written by Homebook's scripts, not this app).
- Planned: find the website lead and write sessions to the ledger; store recordings and transcripts; two AI pockets (next step for inside sales, brief for the designer); the real build (React installable app, Node.js API).
- Proven: 15 named tests in headless Chrome with a fake clock. No Claude.
- Biggest open risk: nothing real is wired. It cannot find a sandbox home, so the story's step 4 is open.

## Read more
- [PRD](PRD.md), [Data model](ER.md), [Tests](TESTS.md), [Evals](EVALS.md), [Changelog](CHANGELOG.md)
- [Spec](../../SPEC.html), [README](../../README.md)

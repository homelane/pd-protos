# Conversation Recorder: PRD

> PD's working prototype, a private side project on this Mac. Not HomeLane's system or a HomeLane document. Version scope: `Conversation Recorder/` (`ConversationRecorder-prototype.html`, `test/`). Spec: [SPEC.html](../../SPEC.html).

## 1. Summary
Every meeting with a customer should be on record, on the right customer and lead. The Recorder makes the sales champ verify the customer's number by OTP first, finds or creates the customer and lead in Salesforce, tags the meeting type, then records it on the phone or a paired NeoSapien. In this prototype everything is simulated: no SMS, no Salesforce, no microphone, no upload. It is one HTML file, opened in Chrome or served by Homebook's sandbox at `/recorder` as screen 3 of the story.

## 2. Goals and non-goals
**Goals**
- Verify before you record, so a recording cannot land on the wrong customer.
- Show the customer's Salesforce IDs, stage and owner before recording.
- Tag every meeting with its type and where it was recorded.
- Say plainly what is simulated (README lists each part).
- One demo code across the story: 1234 (10 Oct 2026).

**Non-goals (for now)**
- Real SMS, Salesforce, audio and storage.
- Transcripts and writing to the ledger.
- Champ sign-in (the champ is fixed in the code).
- A consent step on screen (covered in the one-pager the README links).

## 3. Users and personas
| Who | What they do |
|---|---|
| Sales champ | Verifies the customer, tags the meeting, records it |
| Designer | Records design sessions the same way |
| Inside sales (planned) | Finds the website's new lead and records the first call |
| PD | Plays it on screen 3, "Sales and design", of the sandbox story |

## 4. Scope
**In:** OTP verification; find or create the customer and lead (simulated); meeting type and device; recording and saving (simulated); being served in the sandbox.

**Out:** real outside calls; transcripts; ledger writes; sign-in; on-screen consent.

## 5. Epics and stories
Paths without a folder are in `ConversationRecorder-prototype.html`.

### Epic E1: Verify the customer
Goal: the right customer before anything is recorded.

| ID | Story | Acceptance criteria | Status | Since | Where |
|---|---|---|---|---|---|
| E1.S1 | As a sales champ, I want to enter the customer's mobile with +91, spaced as typed, so that I key it without mistakes. | 10 digits starting 6 to 9; clear error under the field (test 3) | Built | 2026-09-28 | `#s-verify` |
| E1.S2 | As a sales champ, I want the OTP on the same screen in four boxes with paste, auto-advance and Change number, so that the customer reads it out and I type it fast. | Simulated, no SMS sent (test 4) | Built | 2026-09-28 | `#s-verify` |
| E1.S3 | As a sales champ, I want 3 wrong tries then Resend, Resend after 30 seconds, and "Use demo code", so that the flow is safe and demoable. | `MAX_ATTEMPTS` = 3; `DEMO_OTP` = 1234 (tests 2, 5, 6) | Built | 2026-09-28 | `MAX_ATTEMPTS`, `#fill-demo` |

### Epic E2: Salesforce lookup
Goal: the customer and lead the meeting belongs to.

| ID | Story | Acceptance criteria | Status | Since | Where |
|---|---|---|---|---|---|
| E2.S1 | As a sales champ, I want an existing customer found by number with Customer ID, Lead ID, lead stage and owner, so that I tag the right lead. | One mock record keyed by the README's first demo number; shows "Existing customer" (test 7) | Built | 2026-09-28 | `crm` |
| E2.S2 | As a sales champ, I want a new number to create a customer and lead, so that a first meeting is still recorded. | New IDs, stage New, owner You, a name field; `HLC-` format is a placeholder; found as existing until reload (test 8) | Partial | 2026-09-28 | `openDetails()` |

### Epic E3: Details, recording and saving
Goal: tag, record and confirm the meeting.

| ID | Story | Acceptance criteria | Status | Since | Where |
|---|---|---|---|---|---|
| E3.S1 | As a sales champ, I want to pick the meeting type from 8 types plus Other, so that every recording is tagged. | Required; Other asks for a description (test 9) | Built | 2026-09-28 | `#mtype` |
| E3.S2 | As a sales champ, I want to choose this phone or NeoSapien, shown only when paired, so that I use the device I have. | Pairing simulated, tied to the demo number | Built | 2026-09-28 | `#device-set` |
| E3.S3 | As a sales champ, I want a recording screen with customer, type and lead on top, a timer, a waveform, Pause and Resume and Stop and save, so that I know what is being recorded. | No microphone access; waveform animated (test 10) | Built | 2026-09-28 | `#s-record` |
| E3.S4 | As a sales champ, I want a saved screen with NeoSapien sync, upload progress, "Tagged to the lead in Salesforce", a summary and Start a new conversation, so that I know it is filed. | Nothing uploaded or stored; at least 1 s recorded; new conversation resets everything (tests 11, 12) | Built | 2026-09-28 | `#s-saved` |
| E3.S5 | As any user, I want a stepper, the HomeLane palette and Lato, errors read aloud and focus on each title, in one file, so that it is clear and accessible. | `aria-current` follows; a late timer cannot move the user on; no page errors (tests 1, 13, 14, 15) | Built | 2026-09-28 | `:root` |

### Epic E4: In the Homebook sandbox
Goal: the Recorder as a screen of the connected story.

| ID | Story | Acceptance criteria | Status | Since | Where |
|---|---|---|---|---|---|
| E4.S1 | As PD, I want the sandbox to serve the Recorder at `/recorder`, opened from the launcher's screen 3, so that it plays in the story. | `GET /recorder` on 5280; don't move or rename the file | Built | 2026-10-09 | `../OMS Alterego/oms-console/server/src/sandbox.js` |
| E4.S2 | As PD, I want demo code 1234, the same as the website and the sandbox, so that one code works across the story. | Was 2468; `npm run doctor` checks both match | Built | 2026-10-10 | `DEMO_OTP` |
| E4.S3 | As a designer, I want the test homes' conversations on the ledger filed as the Recorder's, so that transcripts sit on the home. | Written by Homebook's scripts with source `recorder`, not by this app; m4a excerpts for Ben-T-3020000002; whole transcripts for 02 to 04 | Partial | 2026-10-11 | `../OMS Alterego/oms-console/server/scripts/attach-files.js` |

### Epic E5: On the ledger (planned)
Goal: real sessions on the home's record.

| ID | Story | Acceptance criteria | Status | Since | Where |
|---|---|---|---|---|---|
| E5.S1 | As inside sales, I want to find the website's new lead on the sandbox ledger, so that the first call lands on that home. | Story step 4; today the demo numbers are not Ben-T homes | Planned | 2026-10-09 | `../OMS Alterego/sandbox-plan/Roster-Sandbox-Plan.md` |
| E5.S2 | As a sales champ, I want each session written to the home's trail on the ledger, so that the meeting is on record. | Sandbox phase 1 | Planned | 2026-10-09 | `Roster-Sandbox-Plan.md` |
| E5.S3 | As a designer, I want each recording and transcript stored in the ledger's file store, so that it can be played and read later. | Sandbox phase 2; no speech-to-text in the sandbox | Planned | 2026-10-09 | `Roster-Sandbox-Plan.md` |

### Epic E6: AI pockets (planned)
Goal: AI does the first pass and a person decides.

| ID | Story | Acceptance criteria | Status | Since | Where |
|---|---|---|---|---|---|
| E6.S1 | As inside sales, I want a suggested next step, a brief for the designer and a follow-up draft from the estimate, the looks picked and the first call, so that the hand-off is fast. | Pocket 1; without the model, rules by tier and timeline | Planned | 2026-10-09 | `Roster-Sandbox-Plan.md` |
| E6.S2 | As a designer, I want the brief pulled from each transcript, each item tied to its line, for me to confirm, so that nothing said is lost. | Pocket 2; today the briefs are seeded by Homebook's scripts | Planned | 2026-10-09 | `Roster-Sandbox-Plan.md` |

### Epic E7: The real build (planned)
Goal: a phone app with no secrets on the phone.

| ID | Story | Acceptance criteria | Status | Since | Where |
|---|---|---|---|---|---|
| E7.S1 | As the team, I want real OTP, Salesforce and storage through a Node.js API that owns every call, so that the phone holds no secrets. | Reasoning in the one-pager the README links | Planned | 2026-09-28 | `README.md` |
| E7.S2 | As a sales champ, I want a React (Vite) installable web app on my phone, so that it runs where I meet customers. | HomeLane approved stack | Planned | 2026-09-28 | `README.md` |
| E7.S3 | As a sales champ, I want to pair NeoSapien from my own phone, so that the device option is real. | Today pairing is tied to a demo number | Planned | 2026-09-28 | `README.md` |

## 6. Workflows
1. **Verify.** The champ types the customer's mobile and taps Send OTP; the number locks, four OTP boxes appear and Resend counts down 30 s. The customer reads out the code; the champ types it (or taps Use demo code). Three wrong tries lock Verify until Resend.
2. **Details.** After 0.9 s the customer card shows: existing (name, city, IDs, stage, owner) or "New lead created" with new IDs and a name field. The champ picks the meeting type and, if a NeoSapien is paired, the device.
3. **Record.** The recording screen shows the customer, type and lead, a timer and waveform; Pause and Resume; Stop and save.
4. **Saved.** For NeoSapien, a sync step first; then upload progress to 100%, "Tagged to the lead in Salesforce", and the summary. Start a new conversation resets everything.
5. **In the story (planned beyond the page).** Today the sandbox only serves the page. Planned: the Recorder finds the website's lead on the ledger and writes the session and its transcript to the home.

## 7. Data
Nothing is stored. The page keeps a mock Salesforce map and one session's state in memory; new customers last until reload. The test homes' transcripts on Homebook's ledger come from Homebook's fixtures, filed with source `recorder`. Full model: [ER.md](ER.md).

## 8. Non-functional requirements
- **Nothing leaves the page:** no network call, no microphone (test 1 checks "nothing sent anywhere, no audio captured"). Lato loads from Google Fonts and falls back to Arial offline.
- **No real data:** one mock customer and a fixed champ, both fictional; demo numbers in the README only.
- **Served locally:** by the sandbox on 127.0.0.1:5280, or opened as a file.
- **No Claude, no cost.**
- **Real build:** the phone holds no secrets; a Node.js API owns every outside call.
- **Accessibility:** errors read aloud, focus on each screen's title, reduced motion respected.

## 9. Dependencies and interfaces
- **Homebook sandbox:** serves this file at `GET /recorder` from `../OMS Alterego/oms-console/server/src/sandbox.js` (`PAGES`). The launcher (`server/sandbox/launcher.html`) opens it on screen 3. Don't move or rename the file.
- **AEO website:** shares the demo code (`DEMO_OTP` here, `GATE_DUMMY_CODE` in `../AEO Web Alterego/web/src/server/gate.ts`).
- **Homebook scripts:** `attach-files.js` files transcripts as the Recorder's (`source: 'recorder'`) or InsitePro's when a PM or installation manager took part.
- **Protos doctor:** checks the code matches and the file is where the sandbox expects it.
- **Planned:** Salesforce, an SMS gateway, storage and NeoSapien through a Node.js API; the ledger's events and file store.

## 10. Quality
- [TESTS.md](TESTS.md): 15 named tests in `test/recorder.test.mjs`. Static checks on the file, then the real page in this Mac's headless Chrome with a fake clock (resend, fetch delay and timer run instantly). Run by `npm test` here and by `npm run test:all` in Protos. No release gate is named for the Recorder.
- [EVALS.md](EVALS.md): no Claude agent.

## 11. Open questions and risks
- **Spec vs code:** the spec's "What's built" has no row for the 15-test suite, and its spec-updated date (14 Oct 2026) predates it. The spec counts 4 screens and 9 meeting types, which the code matches.
- Which Customer ID to show: the placeholder `HLC-` format or the customer ID on quotes (the `Ben-P-` ID). PD's call.
- How the Recorder finds a sandbox home: by the test home's number or its Ben-T ID. PD's call when story step 4 is built.
- Consent wording, Salesforce rules and NeoSapien pairing for the real app: parked as team steps.
- Known: it cannot find website leads; its sessions do not reach Homebook; there is no sign-in; new customers are lost on reload.
- The README's one-pager and live copy are private claude.ai links, not files in this folder.

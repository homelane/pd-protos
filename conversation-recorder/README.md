# Conversation Recorder

Part of [Protos](../README.md).

Product documents: [docs/product/](docs/product/) holds the one-pager (with the business case), the PRD with epics and stories, the data model, every test and agent eval, and the commits.

A prototype for sales champs and designers. The champ verifies the customer's number by OTP, the system fetches or creates the customer and lead in Salesforce, the champ tags the meeting type, and the conversation is recorded on the phone or a paired NeoSapien. No audio is recorded; OTP, Salesforce and storage are simulated.

- **[ConversationRecorder-prototype.html](ConversationRecorder-prototype.html):** the prototype, one self-contained file (HTML, CSS and JS, with the HomeLane logo embedded). Open it in Chrome. It loads Lato from Google Fonts and falls back to Arial when offline.
- **One-pager:** architecture, Salesforce rules, consent and risks, open questions. It lives in the [Claude doc](https://claude.ai/code/artifact/8c505581-e29e-4486-9d64-08045199a8f2).
- **Live copy:** the same prototype as a [claude.ai artifact](https://claude.ai/artifact/3Qgq7z8m2MTyDnAjQTCvQo). It is private until shared from its Share menu.

## Demo

| Number | Flow |
| --- | --- |
| 90000 12345 | Existing customer. Details are fetched, and a paired NeoSapien shows as a recording option. |
| 90000 56780, or any other valid number | A new Customer ID and Lead ID are created. No NeoSapien is paired, so it goes straight to Start recording on the phone. |

- **OTP:** tap **Use demo code** (the code is 1234, the same as the website and the Roster sandbox).
- A number created in the demo is found as an existing customer on the second try, until the page is reloaded.

## Where to change things

Everything sits in the one HTML file.

- **Mock Salesforce records:** the `crm` object in the `<script>` block, keyed by the 10-digit number. `neo: true` means a NeoSapien is paired for that demo number.
- **Demo OTP and attempts:** `DEMO_OTP` and `MAX_ATTEMPTS` in the `<script>` block.
- **Meeting types:** the options of `<select id="mtype">` in the Details screen. `Other` shows the description field.
- **Brand tokens:** the HomeLane palette and Lato stack in `:root` at the top of the `<style>` block.

## What is simulated

- OTP send and verify
- Salesforce lookup, and creation of a new customer and lead (the `HLC-…` Customer ID format is a placeholder)
- NeoSapien pairing (tied to the demo number here; in the real app it depends on the champ's phone)
- Recording (the waveform is animated, no microphone access), upload and tagging

## In the Roster sandbox

The Roster sandbox ledger (`../OMS Alterego/oms-console/server`, `npm run sandbox`) serves this file at http://127.0.0.1:5280/recorder as one of the story's screens. Don't move or rename the HTML file. The Recorder doesn't talk to the ledger yet, so it can't find a website lead (its demo numbers aren't the Ben-T test homes).

## Stack for the real build

React (Vite) as an installable web app on the champ's phone, and a Node.js API that owns every call to the SMS gateway, Salesforce and storage. This follows the HomeLane approved stack; the reasoning is in the one-pager.

# AI Showcase Alterego

Part of [Protos](../README.md). PD-only prototypes on synthetic data, built to show the organisation where HomeLane is headed (PD, 17 Oct 2026): **AI that does the work**, not AI that advises.

Product documents: [docs/product/](docs/product/) holds the one-pager (with the business case), the PRD with epics and stories, the data model, every test and agent eval, and the commits.

## The four showcases (http://127.0.0.1:5250), each handing its work to another prototype

On 15 Nov 2026 (PD) the fifth, Film your kitchen, went with SpaceCraft v5's customer interface: it opened the measured kitchen in v5's widget, and the society page opened units in v5's public home page. Both are in git history.

| Page | What people see | Claude does | Hands its work to |
|---|---|---|---|
| The family's concierge | A WhatsApp-style phone: where the kitchen is, why panels were remade, what a shoe rack costs, in their language; a photo of a problem becomes a snag with a date | Answers through tools from the home's record, as of a day the demo picks | **Homebook**: the snag and the family's photo land on journey 10, where the project manager sees them |
| Studio copilot | A studio visit plays line by line; the copilot keeps the brief, puts looks on screen, catches every promise, suggests the next question; then writes the follow-up and the designer's handover | Listens and writes, and turns the visit into a brief | **SpaceCraft's design engine**: the brief becomes a first design of the family's Type B3 home, priced, before the designer starts |
| Photo checks | A photo at dispatch counted against the design; a photo on site turned into progress, what is left and a note for the family | Checks the photo against the room's units | **Homebook**: the photo and an item request for each thing missing or damaged, in the project manager's InsitePro |
| Society pre-design | A made-up society's five unit types, each designed at three tiers, with a pitch | Writes the pitch | **SpaceCraft's design engine**: each unit type designed at three tiers (`npm run predesign`) |


The home page shows, live, whether Homebook is on and where journey 10 stands.

## How to show each piece

**Before you start.** The key is in `~/.protos/claude.env` and the showcase restarted. For the two Homebook pieces, start the sandbox (`npm run up -- sandbox` in `Protos/`) and take a save point: `npm run journey -- save before-showcase`. Afterwards, `npm run journey -- reset 10 --to before-showcase` takes back what the demo wrote to journey 10 and keeps everything else.

1. **The concierge → Homebook.** Press **Chat on Homebook's day** (after the family moved in), then tap **Wardrobe photo**. Claude reads the photo, says what is wrong, raises the snag and tells the family who comes and when. The snag shows "In Homebook" with its number (S3 the first time) and three links: open **Homebook** (the snag and the WhatsApp photo on the home's record), **Project manager's InsitePro** and **Family's app**. Say: nobody typed anything into a system.
2. **Studio copilot → SpaceCraft.** Press Play (Fast). Every ten lines the panel updates: the brief, the looks to put on screen, promises, what to ask next. Press **Wrap up**: the follow-up WhatsApp, the designer's handover, and then **SpaceCraft's first draft**, the family's whole home designed from that brief against their budget, with their must-haves in it. Say: the designer starts from this, not a blank plan.
3. **Photo checks → Homebook.** Choose Site progress, Kitchen, tap a sample (or take a photo), **Check it**. Then **Send to Homebook**: the photo goes on the home's record and each missing or damaged thing becomes an item request (IR-…) in the project manager's InsitePro, under replacements. On journey 10, a finished home, InsitePro lists them as overdue.
4. **Society pre-design.** Pick Type C, show the three designs and **Write the pitch**.

## Nothing leaves this machine except Claude

- **Server:** `src/egress.mjs` is loaded first and refuses any outbound request (fetch or raw http/https) to anything but `api.anthropic.com` and this machine. Homebook must be on this machine too (`SHOWCASE_HOMEBOOK`, default the sandbox at `http://127.0.0.1:5280`); anything else is refused at start.
- **Browser:** every page and answer carries a Content-Security-Policy that lets the page load and call only this server: system fonts, no CDNs, no inline scripts.
- **Binding:** `127.0.0.1` only.
- `npm test` proves all three (example.com, Google Fonts and google.com are refused; no outside address appears in any page or script).

## The key

One file, outside every project folder so it can never be committed: **`~/.protos/claude.env`**, holding one line:

```
ANTHROPIC_API_KEY=sk-ant-...
```


## Commands (run in `AI Showcase Alterego/`)

| Command | What it does |
|---|---|
| `npm start` | The showcase on http://127.0.0.1:5250 |
| `npm test` | The outbound guard and the browser lock, no outside addresses, the catalogue read in place with no white look first, the seeds; Homebook only on this machine and reported when down; the copilot's brief designed by SpaceCraft (about 4 s) |
| `npm run seed` | Copies journey 10's home and studio transcript and four HomeLane renders into `seed/` and `public/samples/` |
| `npm run predesign` | Designs the society's unit types at three tiers with SpaceCraft's design engine into `seed/society.json` (about 2 minutes) |

## Folder map

```
src/egress.mjs        the one door out (Claude's API only) and the browser lock headers
src/claude.mjs        Claude Opus 5.5: the key from ~/.protos/claude.env, structured answers, tool loops, images
src/catalogue.mjs     the catalogue and its looks, read through SpaceCraft v5's catalogue reader
src/concierge.mjs     the concierge's tools and conversation
src/copilot.mjs       the studio copilot, and its brief for SpaceCraft (aicore.brief.v1)
src/sc-engine.mjs     SpaceCraft's design engine, in a child process (scripts/design-brief.mjs)
src/photos.mjs        photo checks
src/homebook.mjs      what goes to Homebook: journey 10's snags, photos and item requests
src/society.mjs       society pre-design and its pitch
src/server.mjs        the server and API (:5250)
public/               the pages (one script file each; no inline scripts)
seed/                 home.json, studio-visit.txt, society.json (copied or generated once)
scripts/              build-seed.mjs, predesign-society.mjs, design-brief.mjs
test/                 showcase.test.mjs
```

The society uses SpaceCraft's own template plans; builders' brochure plans (SpaceCraft's plan corpus) are never shown here.

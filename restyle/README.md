# Restyle Alterego

A top-of-funnel web app, open to any visitor (PD, 6 Dec 2026): take or upload a photo of a room, pick a HomeLane look, and see the room restyled, with pieces like it from the catalogue. Looking good comes before catalogue accuracy.

**P0:** the whole flow runs on this Mac. The image model is a stand-in (`RESTYLE_PROVIDER=mock`) that grades the photo toward the look's colours and is labelled a colour preview. Choosing a real image model, and its key, is PD's call. Until he makes it, no photo leaves this Mac.

## Run

```bash
npm install && npm install --prefix web
npm run looks      # style packs from SpaceCraft, read-only -> .data/looks.json
npm start          # API on 127.0.0.1:5291
npm run web        # web app on 127.0.0.1:5292 (/api passed to :5291)
npm test           # API tests on a throwaway store
```

## Folder map

```
scripts/build-looks.mjs   style packs: SpaceCraft's room styles x the Showroom's renders, prompts, catalogue pieces
server/server.mjs         the API (Fastify): rooms, sample, restyle jobs, files by opaque name
server/prompt.mjs         the instruction an image model gets for a look (server-side only)
server/providers/         image providers; only mock so far
web/                      Next.js 15 app: app/page.tsx is the whole flow
test/                     API tests
.data/                    looks.json, uploads/, results/ (not in git; uploads and results deleted after a day)
```

## What it reads

From `SpaceCraft Alterego/`, read-only: `prototype-3/js/room_styles.js`, `prototype-3/data/v2/hl_catalogue.js` and its `data/thumbs/`, and `showroom/renders/<flat>/` (`RESTYLE_FLAT`, default `avalon-park-d1`). It serves those images by opaque name only.

## Settings

`PORT` (5291), `RESTYLE_PROVIDER` (mock), `RESTYLE_DAILY_CAP` (20 a device), `RESTYLE_KEEP_HOURS` (24), `RESTYLE_DATA`, `RESTYLE_FLAT`, `RESTYLE_API` (for the web app).

## Next

1. A real image model behind `server/providers/` (PD picks it).
2. Sign-in with a one-time code, a ballpark, and handing the lead to a designer through Homebook.
3. Floorplans to rooms, then video walkthroughs.
4. Moderation and a watermark.

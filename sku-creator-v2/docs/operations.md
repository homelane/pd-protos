# Running V2

How to run SKU Creator V2 as the catalogue engine on this Mac, keep it healthy, and put it back if something goes
wrong. It is PD's prototype: it runs on this Mac only, and nothing here puts it on a network.

## Start and stop

| What | How |
|---|---|
| Run it | `npm start` in a terminal tab. It starts V2's Postgres if it isn't up, builds the screens, starts the server on 127.0.0.1:4192 and works out the heavy lists ahead (about 15 s). |
| Stop it | Ctrl-C in that tab. The server closes, then the Postgres it started. |
| If it falls over | `npm start` starts the server again after 2 s, at most 5 times in 10 minutes, then leaves it down and says so in the log. |
| Screens | http://127.0.0.1:4192/ (each person picks their name; their role decides what they see and may do). |
| SpaceCraft on V2 | SpaceCraft v3's top bar: Catalogue, then V2 (this browser remembers it; `?catalogue=v1` or `v2` picks one for one page). Switching saves the open home and opens it again on the other. A practice home or a test plan's check is never sent to V2 as a project. |

`npm run serve:pg` (with Postgres from `npm run pg`) still runs the server alone, as before.

## Is it healthy?

- `curl http://127.0.0.1:4192/health`: Latest, its snapshot, the feed's size, each consumer's cursor, uptime and memory.
- The log: `.data/logs/v2-<day>.log` (the last 30 days). A request slower than 2 s is logged as `slow`. A fault in
  the database or the code is logged as `fault` with where it happened, and the page is told only that it happened.
- `npm run continuous -- --no-claude` (about 7 minutes): every phase's test, and what must always hold of the real
  store, on a live clone of it. Without `--no-claude` it also runs the agents on Claude, which spends from the $20.
- `npx tsx tools/perf.ts`: how fast it answers at its size.

## Backups

- **Automatic:** a backup a day while it runs on Postgres (one at start if the last is more than 20 hours old), the
  last 14 kept in `.data/backups/v2-<when>/`.
- **By hand:** `npm run pg:backup`, while it runs. It reads every table in one consistent snapshot. At 33,000 items it
  takes 14 s and 70 MB.
- **Look at a backup:** `npm run pg:restore -- --from .data/backups/v2-<when> --db v2check`, then point a script at
  that database. Drop it when done.
- **Put V2 back as it was:** stop V2, then `npm run pg:restore -- --from .data/backups/v2-<when> --db v2 --real`.
  Every table is emptied first and every count is checked against the backup.

`.data` is not in git: backups, the store, the photos and the logs live only on this Mac. Copy `.data/backups` somewhere
else to keep them safe from this Mac.

## Security

- It answers only on 127.0.0.1, and only to the names `127.0.0.1` and `localhost`. A page whose name has been pointed
  at this Mac (DNS rebinding) is refused.
- Reads and writes of the catalogue need a person signed in on the screens, or the write token in `.data/token` (for
  scripts). Costs and margins are shown only to roles that see them.
- What any page on this Mac may read (the feed, snapshots, SpaceCraft's patch, models) carries no cost. The one thing
  such a page may send is a design for its profit, and the answer carries no cost either.
- A write from a page of another site is refused. The token is compared in constant time. A request body is capped at
  64 MB.
- Never print or copy `.data/token`, `.data/pg.url` (Postgres's password) or `~/.protos/sku-creator-v2.env`.
- **To do before others use it:** the Admin person has no passcode, so anyone at this Mac can act as Admin on the
  screens. Setting one is PD's (Admin screen).

## What it can't do yet

- The HomeLane Store's 31,000 items are in V2 but not in SpaceCraft: they need the catalogue served to SpaceCraft in
  parts, not in one file. A piece made in V2 from a store item does reach SpaceCraft.
- A store item's cost is assumed from its HDS line's margin until Valence gives buying prices (decision 24).
- Cancellations count by a model whose shares are assumptions (decision 25).
- Nucleus has no price for some choices (a knob handle, some glass). V2 doesn't offer them on new items, and the live
  items that have them are listed by the sweep.

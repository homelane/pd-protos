# Roster ledger service

The event ledger that sits beside the OrderWise core. OrderWise stays the master of what it holds;
the ledger keeps the history and every fact OrderWise never held, and is the one place every Roster
capability and mini‑app reads from and writes to.

## Run

```bash
npm install          # once, in this folder
npm start            # http://127.0.0.1:5180
npm test             # the service end to end on a throwaway store
```

From the console folder: `npm run ledger` and `npm run ledger:test`. Roster and InsitePro connect on
load when the service is up ("Ledger connected" in the prototype strip) and run on local data when it is not.
`ROSTER_DATA` moves the store; `PORT` moves the port.

## What it holds

- **PGlite** (Postgres in‑process) in `data/pg`. `events`: every live event, by id, with its source.
  `core_rows`: the OrderWise stub, where every correction is a new row. `sync_state`: the adapter's watermark.
- **The seed book** is not stored: it is the generated baseline, rebuilt at start exactly as the browser
  builds it. Live events replay on top, keeping their ids.

## API

| | |
|---|---|
| `GET /api/health` | homes, live events, core rows |
| `GET /api/events/live?since=&orderId=` | live events after a sequence number; what Roster polls |
| `POST /api/events` | a person: `{ orderId, actionId, params, actor, id? }`, checked by the edit layer. A system: `{ orderId, source, event: { type, data, at? } }`, type must be in the vocabulary |
| `GET /api/orders`, `/api/orders/:id`, `/api/orders/:id/events` | derived homes, redacted unless `full=1` |
| `GET /core/orders`, `/core/orders/:id` | the OrderWise shapes from the field inventory, with each order's row history |
| `POST /core/orders/:id/rows` | a write in OrderWise: a new row, then the push |
| `POST /core/push` | what the real OrderWise will call with each row it writes |
| `POST /core/reconcile` | the poll that catches a missed push; runs every 2 minutes and every hour |

## The adapter

A core row becomes the event it stands for: a plan date becomes `plan.expected_set` or `task.done`,
a payment `payment.received` or `payment.link_sent`, readiness `readiness.updated`, a status
`order.status_set`, a stakeholder `stakeholder.assigned`, a factory `factory.assigned`. A row's free‑text
reason is mapped to the reason vocabulary; a later correction's text replaces an earlier one, never a coded reason.
When the real OrderWise endpoints exist, `core.js` swaps its projection for them; nothing above it moves.

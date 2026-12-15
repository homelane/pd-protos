# Catalogue storefront (internal prototype)

The catalogue as a storefront for HomeLane's own teams (PD, 21 Oct 2026): every live SKU, filed by group and type,
sortable and filterable by family, group, type, who makes it, how it is priced, its offer price and what it has to look
at. Each type shows its 2 or 3 chosen units first. Each unit has a photo of it in a room, its 3D, its family, its sizes
and finishes, why it costs what it does, the checks its price does not pass, and its card as text for an LLM.
Internal: it shows what each unit costs us.

**Prices.** The MRP is struck out. Each unit shows its offer price: the discount every client gets by default (the start
of each class's band in SpaceCraft's quote: …% off woodwork, …% off the rest), on orders of ₹… and above, a price
version (PD, 21 Oct 2026; `OFFER` in `picks.mjs`). The deepest discount SpaceCraft may give to fit a budget, and what the
unit costs us, sit beside it.

```bash
npm run storefront          # build the cards from SKU Creator's API and SpaceCraft's release, then take the photos
npm run storefront:serve    # on its own: http://127.0.0.1:5260 (optional)
# inside SKU Creator: its Storefront tab, http://localhost:5195/shop (the server serves it at /storefront/; Rebuild there runs the build)
```

Run both from `SKU Creator Alterego/`, with SKU Creator's API up (`npm run dev`, :4100). The build only reads.

## What is where

| File | What it does |
|---|---|
| `picks.mjs` | The groups and types, each type's one line and search words and the units it shows first (with their proposed names); `classify` files every live SKU under a type, `familyOf` gives its family (a store product in its sizes and colours, a wall paint in its colours, else SKU Creator's family code), `plainName` names a unit by rule (plain English first, never a size), `OFFER` the offer price version |
| `build.mjs` | Writes `site/data/index.json` (every card, light), `site/data/cards/<code>.json` (each in full), `site/data/catalogue.txt` (every card as text) and `site/models/` (the GLBs the release carries inside it). SpaceCraft's model and photo files are served from SpaceCraft (`sc/models`, `sc/thumbs`), not copied. About 15 s |
| `shoot.mjs` | Takes each unit's photo in the photo room in headless Chrome (`tools/release/chrome.mjs`), four at a time, into `site/shots/`; keeps a photo unless its model is newer (`--all` retakes every one). About 20 minutes for all 2,137 from nothing. No render service: the picture is the 3D view |
| `serve.mjs` | Serves `site/`, three.js from SKU Creator's `node_modules` and SpaceCraft's model and photo files, on 127.0.0.1 only |
| `site/` | The page (`index.html`, `app.js`, `style.css`) and the photo room (`room.html`, `room.js`: `?code=B2S` for its photo, `&i=1` to turn it in 3D) |

`site/data`, `models` and `shots` are built, not kept in git.

## A card

- **Facts**: what SKU Creator holds (its live version, sizes and their prices, boards, every front finish's price, hardware).
- **Text**: written from the facts by `build.mjs`, never by hand, so it cannot drift from the SKU.
- **Why**: every cost line with its rate's source and whether it is assumed, the markup by class and who decided it, the rule's price and its window, the listed price and the reason it differs.
- **Checks**: under the floor, over the ceiling, an assumed rate that matters, a jump between two sizes the other steps don't have, the same build priced twice, a cove with no cove costed, delivery outweighing the unit, a cabinet priced by the running foot, a bought piece's assumed buying price.

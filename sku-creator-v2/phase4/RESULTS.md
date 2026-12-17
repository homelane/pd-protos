# Phase 4: the screens

*4 Nov 2026. Every layer of the catalogue has a screen. A person changes it there through the same API an agent will use in phase 5, and each change can be undone from Activity. The exit test passes in a real browser on a copy of the store. Run it again with `npm run phase4:exit` (with V2's own server stopped).*

**The governing thought.**
- **Every layer is changed on a screen, and every change is undone as a change of its own.** Nothing is edited in place: an undo puts back the row that was there before.
- **Where an undo lands depends on the layer.**
  - Masters and items change on their own, so an undo takes effect at once.
  - Costs, the policy and rule tiers change only in New. A published one comes back through New, gets checked, and is published again. A price version is never overwritten.

## What was built

- **Masters are rows** (`packages/store/src/masters.ts`, `npm run phase4:masters`).
  - They were made once from the copy of v1: 7 board materials, 20 finishes, 13 hardware makes and 992 shades.
  - The shades are the Core Finish board: 843 live and 149 discontinued, 517 with a colour and 169 with a texture.
    - Each keeps what the sheet says: HomeLane code, ERP code, vendor, surface and where it is sold.
    - The textures are copied into the store's media folder (8.4 MB).
  - The vocabulary items are configured with now comes from these rows. It came out the same as before, so no price moved.
  - A change writes a new row and moves the pointer.
    - When it changes the vocabulary (a shade added, renamed or discontinued), Latest's snapshot is made again in the same transaction, and the difference goes on the feed.
    - A look alone moves no snapshot.
  - Closing or discontinuing a master that a live item uses is refused.
- **Rule tiers are rows in the price version** (`packages/store/src/rules.ts`).
  - There are 69 rules, 54 of them with a tier a person can change: must-have, good-to-have or off. The other 15 work a value out.
  - The item check grades by Latest's tiers.
  - When New changes a tier, its check runs the rules over every live item. It stops the publish if an item that passed now breaks a must-have.
  - The rules' numbers stay in code until phase 6.
- **Undo** (`packages/store/src/undo.ts`). Every change but an import can be undone, each as a new change that points at the one it takes back. That covers:
  - a cost, a policy row or a rule tier;
  - a version's cities, its New, a drop or a publish;
  - an item's publish, or its withdrawal;
  - a proposal, an approval or a refusal;
  - a master added, changed, closed or removed.

  An undo is refused when what it would put back has changed since. Undoing an undo brings the change back.
- **What the screens change.**
  - **Items:** a person's edit becomes a new item version, proposed: the name, each size's least, most, step and default, each slot's default shade, and the finishes it is offered in.
  - **Undoing an item's publish:** the version before goes live again, checked first. A new item is withdrawn from Latest's snapshot.
  - **Undoing a version's publish:** it opens a New that puts back every row the publish changed, checks it, and waits for the price owner.
- **The server.**
  - It serves the screens at `http://127.0.0.1:4192/`, opening which gives the browser a session. All of their reads need that session (cookie) or the write token: they show costs and margins. Their writes need the same, plus a name, and a page on another origin can use neither.
  - The feed, snapshots, the engine bundle, textures and SpaceCraft's patch stay readable by any page on this Mac. None of them carries a cost.
- **The screens** (`packages/web`: React 18, as v1, built with esbuild, no Vite). They use v1's look: Lato, Royal Blue, even grids, panels over the page.

| Screen | What a person does there |
|---|---|
| Items | 931 live items, priced on Latest: price, what it costs us, margin. In an item's panel: its 3D model in any front shade, its bill of quantities, a price at any setting, an edit proposed, then checked, approved and published, its versions and its changes |
| Masters | Shades, finishes, boards, hardware: codes, vendor, ERP, how many live items use each; change, add, close, discontinue, put back |
| Looks | Every shade as a swatch, and on any item in 3D; its colour, surface, roughness and metalness tried live and saved |
| Costs | Every cost row by section and city, with its source; a change or a new city row goes into New, which shows what Latest has |
| Policy | Each class's discount band and margins, the channel and brand layers, the offer, the design fee, GST and rounding; a change goes into New |
| Rules | Every rule with its basis and source; its tier changed in New |
| Versions | New, Latest and Old; New's difference row by row; its check (prices that move, lost prices, selling rates, rules newly broken); publish or drop; undo a publish |
| Activity | Every change, who made it, what it was and is, and its Undo |

The bar at the top always shows Latest, and New when it's open, with its number of changes, whether its check passes, and Check.

## The exit test

The test is that every layer can be changed by a person on a screen, with undo. It ran on a copy of V2's store, thrown away after, with V2's server on a free port and the screens in the release gate's headless Chrome. The "person" typed a name, made each change on its screen, then pressed Undo on Activity.

| Layer | The change, on its screen | Change | Undo on Activity | As it was after |
|---|---|---|---|---|
| Masters | a shade's ERP code set (Masters) | 0.2 s | 1.5 s | the same master row |
| Looks | a shade's colour changed (Looks) | 1.0 s | 0.5 s | the same master row |
| Costs | BWR plywood 18 mm up 5%, which opened New (Costs) | 0.2 s | 0.2 s | New's content the same as Latest's |
| Policy | the modular class's ceiling margin raised by two points, in New (Policy) | 0.2 s | 0.2 s | New's content the same as Latest's |
| Rules | `kb.corner-accessory` made a must-have, in New (Rules) | 0.2 s | 0.3 s | New's content the same as Latest's |
| Price version | the board up 5%, checked and published on Versions: 189 prices move, median +1.7% | 1.6 s | 1.6 s: a New put the row back (189 prices move back), was checked and published | Latest's content the same as at the start |
| Items | B2S's widest made 850, proposed, checked, approved and published in its panel | 2.3 s | 1.1 s: the version before is live again | the same live version |

**Passed** on four runs, with no page errors; the times are the last run's, which `phase4/results/exit-screens.json` holds, and `phase4/results/screens/` the screens as the test left them.

## Found on the way

- **An item published while New was open would have stranded New.**
  - The item's own cost rows joined Latest only, so New, missing them, would lose that item's price.
  - Its check would then fail, and it could never be published.
  - The rows now join New too, in the same transaction.
- **A master change moved the snapshot's vocabulary.** The snapshot difference used to refuse that. It now carries the vocabulary whole when it changes, and consumers apply it as they apply items.
- **Masters as rows changed the vocabulary's order,** not its content. Latest's snapshot was made again once, with no item or selling rate different, and the event is on the feed.
- **None of the fixture items breaks a rule.** The test that a must-have stops the publish therefore uses B2S on an MDF carcass, which breaks the board-choice standard.
- **A server closed by killing its tab leaves its lock behind.** The store already treats a dead process's lock as gone. The exit test now opens and closes such a store once, which recovers it, before copying it. Stopping the server with Ctrl-C closes it cleanly.

## Tests

39 pass:
- 17 for the engine;
- 20 for the store, 7 of them for phase 4: masters, costs, policy and drops, rule tiers, items, an item going live while New is open, and what can't be undone;
- 2 for the server.

Both typechecks (server and screens) are clean.

## Not yet

- **The agents (phase 5).** They will propose through the same API, with evidence. Today every proposal and approval is a person's, and a person may approve their own: the approval policy and maker-checker for agents come with them.
- **Sign-in.** The screens ask for a name and keep it on every change. MyHQ sign-on and a separate identity per agent come when they leave this Mac.
- **Bulk changes.** Costs change one row at a time. A rate card in, or a whole sheet's round trip, is the Buyer's work in phase 5.
- **Looks.** Only the imported textures exist: a new texture can't be uploaded yet. Bought pieces have no model made from their geometry here. SpaceCraft doesn't read the looks from V2 yet.
- **Item edits** cover the name, sizes, default shades and finish options. Geometry, hardware and a new item from a drawing are the Engineer's work in phase 5.
- **Rules.** A tier is a row; the numbers move out of code in phase 6.
- **The version check** prices each item at its own setting. Every size and finish is the item check's job.

# Project Atom: the rebuild, loop by loop

PD, 1 Dec 2026: catalogue A is justified on 3 parameters (utilisation, the brands' ethos, running with the minimum), with
separate A, B and C for HomeLane and DesignCafe; an agent on top that leaders can ask, with the taste of last year's rooms
shown in 3D; built on this Mac first, hosted on Vercel once complete. Market availability is left out until there is data.

## Loop 1: the engine and the pages (built 1 Dec 2026)
- Each brand solved on its own homes; the parts nobody sees one shared catalogue (`solveBrands`, `src/solver.mjs`).
- The Brand Key's principles as rules (`src/ethos.mjs`): one spec, one make per function, A held, Signature looks and
  space-saving pieces never below B. Stocking follows from A.
- The sitemap: Overview, How we decide, Last year, Scenarios, Catalogue, Tools, Archive (`web/outcome.js`, `web/studio.js`).
- DesignCafe costs from its own Nucleus export (`src/build.mjs`).

## Loop 2: the room library and kits (built 1 Dec 2026)
- Last year's kitchens, bedrooms and living rooms as constructions: size band, shape (from corner units), modules, front
  palette (decorative fronts only), carcass board, handle; by city where there are 400 or more homes, by region elsewhere.
- The most common constructions per brand, each drawn in 3D from the module geometry Atom already reads.
- Kits from them, and the fit test: how many of last year's rooms a kit builds exactly, near (stand-ins, fillers) or not.
- Built: `src/rooms.mjs`, `web/rooms.js` (Kit library, Front palettes), the room kits rule in the solver.
- Still to check: kitchen shape from corner units on a sample; why a share of HomeLane kitchens and bedrooms show no
  decorative front (prelam fronts, most likely).
- Built 1 Dec 2026: an L or U kitchen drawn on 2 or 3 walls, turning at each corner cabinet in quote order (all 57 L and U
  examples lay out on their walls); a parallel kitchen still reads as straight.

## Loop 2b: the room check (built 1 Dec 2026)
- PD: "Pick some diverse quotes and fit those to the models ... in a plan on the canvas. Apply some rules ... borrow from
  Spacecraft V3 ... point out what the long-tail items are ... Tell what we can do as alternates".
- 3 real kitchens per common kitchen construction and brand (36), laid by SpaceCraft v3's kitchen rules and opened in
  SpaceCraft's own canvas, the long tail numbered and marked; each long-tail item's stand-in from A, or none.
- Built: `src/rooms.mjs` (samples), `src/roomfit.mjs` (tiers and stand-ins), `src/sckitchen.mjs` (v3's rules, the home
  record, SpaceCraft's page served read-only), Room check and Long tail in kitchens in `web/rooms.js`.
- Still to check: the stand-ins with the category team (a close stand-in changes fronts, handles or Gola); the quote's
  front colours on SpaceCraft's units (they draw in SpaceCraft's default finish); SpaceCraft's canvas in a hosted build
  (it is served from this Mac's SpaceCraft folder, with its catalogue's prices: not for Vercel as it is).

## Loop 3: the agent (built 1 Dec 2026)
- Ask Atom: why an item is where it is, the rooms, what a change would do (runs a draft scenario, never saves).
- Reads only the platform's record and says when something is not in the data.
- Claude on the shared key, a $100 cap, a Budget page where admins raise it, every call in a spend ledger.
- Built: `src/agent.mjs`, `web/ask.js` (Ask, Budget). Messages API with tools run here; Opus 5.5 with server-side fallbacks.

## Loop 4: sign-in and Vercel (next)
- Leaders sign in (work email on an access list), each with the same control as PD.
- Scenarios, pins and the agent's spend need a store that lasts on Vercel.
- What goes up, including costs, is confirmed with PD before the deploy.
- Decisions for PD before it goes up: costs and SAP stock values on Vercel or not (Atom's data rule today is this Mac
  only); the store for scenarios, pins and the agent's spend (Vercel keeps nothing between requests); the access list;
  who may raise the agent's budget.

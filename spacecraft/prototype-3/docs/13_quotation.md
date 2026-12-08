# The quotation, at two levels

**What this is:** the customer's quotation opens on what they pay for. The item-by-item list sits under it, for anyone who wants it. Code: `js/quote_summary.js` (`SCQuote`), drawn by `buildQuoteHTML` in `js/editor.js`.

---

## 1. What you are paying for (the first view)

**Room by room, each thing the customer gets is one line**, with its size and its price. Under each line is what that price is made of, by how it is built.

| Line | What it takes in | Size shown |
|---|---|---|
| Kitchen base units, with the counter top | base, drawer, corner, sink and hob units, pull-outs, base fillers, the counter top | shape (straight, L, U, parallel), run length, height, depth, units |
| Kitchen wall units | wall, corner, lift-up, microwave and aqua units, wall fillers | run length, height, depth |
| Kitchen tall units | oven tower, pantry, slim pull-outs | length, height, depth |
| Kitchen lofts | the lofts, their side panels, loft bases and top fillers | run length, height, depth |
| Kitchen appliances | hob, chimney, sink | |
| TV unit (with the wall panel, or the TV wall unit) | the TV units, their top, the wall panel, open shelves beside them | width, height, depth, and the panel's size |
| Wardrobe (sliding, with the loft) | the wardrobe units, their lofts and loft panels | width, height with the loft, depth |
| Vanity (with the granite top and mirror cabinet) | the vanity, its top, the mirror cabinet and shelf | the vanity's width, height, depth |
| Crockery, display, puja unit, shoe rack, dresser, study table, bedside tables, partitions, wall panelling | each its own line | width (or "2 x 0.5 m"), height, depth |
| Furniture | the pieces asked for (suggestions stay under Recommended) | the pieces, named |

**The breakdown under a line**, for example:
- cabinets with white laminate shutters;
- cabinets with aluminium glass shutters;
- drawer units;
- corner units;
- pull-outs and special units;
- the hob and sink units;
- the oven tower;
- lofts;
- the counter top (quartz or granite);
- the mirror cabinet;
- fillers and finishing panels.

Each shows its count where that means something (not on made-to-measure pieces) and its price.

**Prices are list prices, before the saving.** The numbers under them (list, saving, what the customer pays with GST) are unchanged.

## 2. The detailed quotation

- **At the end of the quotation**, and from **Detailed quotation** in the quote's toolbar, which opens every room and scrolls to it.
- **Every item, room by room:** its name, code, finish and grade (an appliance's brand), size in mm (W x D x H), quantity, rate and amount. Identical items are one row.
- **Printing** prints the rooms that are open, so the customer's PDF is the first view alone unless the detail is opened.

## 3. The home in 3D, and the presentation (13 Oct 2026)

**The pictures** (`captureQuoteRenders`, `quoteRooms` in `js/view3d.js`): the whole home from a steep dollhouse angle, then each room the customer gets. Rooms are found by what they are, whatever the plan names them (a traced plan's "Kitchen-1" or "M.. Bedroom"): the living and dining room, the kitchen, the master bedroom, every other bedroom with its bed, and the dressing room. A room in parts shows its biggest part.
- Each room is shot from above at an angle, from its least crowded side. The walls, wallpaper and high cabinets between the camera and the room are cut away, so everything in it is in view.
- 1600 x 1000 pixels, about 100 to 125 KB each.
- Before this, only the sample home's room names were looked for. On Ben-T-3020000008's plan that found only "Bedroom 2", the small part by the door, shot through a full-height wall: one grey picture.

**Where they go:**
- The quotation: the whole home at the top, every room under "Your home, in 3D".
- The email: up to six rooms.
- The presentation: a slide for each room, with its picture, what is in it and the room total.

**What a room slide lists** (14 Oct 2026): the quotation's own lines, from `SCQuote.rooms()` in `js/quote_summary.js`. One line per thing the customer gets, with its size under it: on 02 the kitchen is four lines (base units with the counter top, wall units, lofts, appliances), not 23 rows of units, fillers and loft side panels cut off at eleven. Fillers and finishing panels sit inside the line they finish.
- The rooms with no picture (a foyer, the bathrooms, a utility, a service room) follow on "The other rooms", a card each, eight to a slide. Rooms with the same things at the same price share a card: "5 bathrooms", the vanity's price each and the total together.
- The quotation and the presentation list rooms in the order of what they are: kitchen, living, foyer, the master bedroom, the other bedrooms, dressing room, bathrooms, utility, service. A traced plan's names ("Kitchen-1", "M.. Bedroom") no longer drop the kitchen to the middle.
- A loft on its own (a service room's) is a "Loft", not "Wardrobe, with the loft"; a utility's sink unit is a "Sink unit" and its sink is under "Appliances", not "Kitchen appliances".
- Roster: every Send files them as kind `render` (`fileRenders` in `js/lock.js`), the whole home first, for the customer app's Design tab.

**The presentation's timeline** comes after the investment: "From booking to your keys", with the home in 3D beside it. It shows four steps and what is paid at each, priced from this quote on PD's schedule (12 Oct 2026), as Roster bills it:

| Step | Paid |
|---|---|
| Booking and measurement | 10% |
| Design final | to 20% |
| Production | to half the modular and all the services |
| Delivery and installation | the balance, before dispatch |

The steps add up to the quote exactly. The handover says "8-10 weeks from sign-off", as the investment slide does.

## 4. House style

The quotation and, since 14 Oct 2026, the presentation use Lato throughout (HomeLane's only typeface; the deck was in Fraunces and Inter) and have no em or en dashes.

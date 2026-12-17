# Testing the connected flow

How to check, by hand, that the apps pass a home along: the website's assistant, a new customer on the website, and
booking from a locked quote. Written 13 Oct 2026. All of it runs on the Roster sandbox (:5280) with test homes only.

## Before you start

Every shared app should be up:

```bash
cd $HOME/Downloads/Protos && npm run status
```

If something is down, start it from a terminal tab you leave open (it starts only what isn't running):

```bash
cd $HOME/Downloads/Protos && npm run up
```

Take a save point before you test, so you can put everything back afterwards:

```bash
npm run journey -- save before-testing
```

### Links

| What | Where |
|---|---|
| Website | http://localhost:5201/ |
| Sandbox launcher | http://127.0.0.1:5280/ |
| Roster, the order desk's homes | http://127.0.0.1:5280/roster?brand=homelane&as=order_desk#/homes |
| Customer app | http://127.0.0.1:5280/customer#/Ben-T-30200000NN |
| SpaceCraft | http://localhost:5199/editor.html |
| The floor plan to upload | `SpaceCraft Alterego/prototype-3/test-plans/WhatsApp Image 2026-04-21 at 23.34.03.jpeg` |

## 1. The website's assistant (2 minutes)

1. Open the website and click **Ask HomeLane**.
2. Type a question the site covers, such as "Is GST extra on the estimate?" or "How long is the kitchen warranty?"
   - **Expect:** a short answer in our words, with "Read more: <page>" under it.
3. Type something it can't know from our pages, such as "Can I get the kitchen first and wardrobes later?"
   - **Expect:** it offers "Ask a designer to call me" rather than making something up.

The assistant answers with Claude only when `ANTHROPIC_API_KEY` is set in `AEO Web Alterego/web/.env` (git ignores that
file). After you change the key, restart the website. Without a key it works as before: published answers only, and
the designer's call for anything else.

## 2. A new customer on the website (5 minutes)

The website makes the lead under the lowest free test ID, so it's **Ben-T-3020000008** every time, as long as you
remove it before running again. Start each run with:

```bash
npm run journey -- reset 08 --to empty --yes
```

It removes 08 (and only 08) from Roster; the other homes, the clock and the apps stay. Then use a **private window**,
so the website treats you as a new visitor.

1. In the assistant, ask **"What does a 3 BHK cost?"**. Go through the rooms and the looks, then confirm a test number
   such as **98200 12345** with code **1234**.
   - **Expect:** the estimate range on the website. A new test home appears in Roster's homes list within a second,
     with the estimate on its trail.
2. Choose **See my home in 3D**, then **Upload your floor plan** and choose the file (see the links above). Don't pick
   the Lakeside thumbnail under it: that opens our sample of the same plan, so nothing goes to Roster.
   - **Expect:** "That's Lakeside…" and the home in 3D.
   - In Roster, the home's **Files** tab shows "Floor plan, WhatsApp Image…".
   - In the customer app (`/customer#/<the new ID>`), **Your documents** shows it under "Your floor plan".
3. Book a **studio visit**.
   - **Expect:** the visit on the home in Roster, and as the next step in the customer app.

Remove it afterwards the same way, so the next run is 08 again:

```bash
npm run journey -- reset 08 --to empty --yes
```

## 3. Booking from a locked quote (5 minutes)

1. Save first:
   ```bash
   npm run journey -- save before-booking-test
   ```
2. In SpaceCraft, open the home from the **Start box** (for example Ben-T-3020000002), then **Lock quote** and
   **Send to Roster**.
3. Open the customer app for that home.
   - **Expect:** Home shows **"Pay the booking amount"**: 10% of the quote.
4. Tap **Pay**, choose **UPI**, then **Pay** again. It's test mode, so no money moves.
   - **Expect:**
     - Home moves on to "Final design · Your measurement visit is being scheduled".
     - **Payments** shows the 10% paid with its receipt, and the rest of the schedule: to 20% when the design is final,
       production start (50% of modular, all of services), and the balance before dispatch.
     - **Team** shows the designer, P. Naidu and R. Prabhu.
     - In Roster the home is booked (OB), with the receipt in Files.
5. Undo it:
   ```bash
   npm run journey -- reset 02 --to before-booking-test --yes
   ```

### The payment schedule (PD, 12 Oct 2026)

| Milestone | Modular | Services |
|---|---|---|
| Booking and measurement | 10% | 10% |
| Design final, to R2P | 20% | 20% |
| Production start | 50% | 100% |
| Balance before dispatch | 100% | 100% |

Cumulative. Each step's amount is worked out from the quote's own split between modular and services.

## Putting things back

| To undo | Run |
|---|---|
| The website's test home (it comes back as 08 next run) | `npm run journey -- reset 08 --to empty --yes` |
| Any other test home, to a save point | `npm run journey -- reset 03 --to before-testing --yes` |
| Every journey, the clock and the website's test leads | `npm run journey -- reset all --to before-testing --yes` |
| The last reset | `npm run journey -- undo` |

`npm run journey` lists the save points and where each journey stands.

## If the sandbox won't start

**"address already in use 127.0.0.1:5280".** The old sandbox is still running. Stop it with Ctrl-C in its own terminal
tab, or by its port, then start it again:

```bash
kill $(lsof -nP -iTCP:5280 -sTCP:LISTEN -t)
```

**"RuntimeError: Aborted()" from pglite.** Its data folder is damaged. This happens if two copies were started at once.
Set the folder aside, start the sandbox fresh, then put everything back from your last full save point:

```bash
mv "$HOME/Downloads/Protos/OMS Alterego/oms-console/server/data/sandbox/pg" "$HOME/Downloads/Protos/OMS Alterego/oms-console/server/data/sandbox/pg-broken"
```
```bash
cd "$HOME/Downloads/Protos/OMS Alterego/oms-console/server" && npm run sandbox
```
```bash
cd $HOME/Downloads/Protos && npm run journey -- reset all --to before-testing --yes
```

Only ever run one sandbox at a time. `npm run up` leaves an app that's already running alone; a bare `npm run sandbox`
starts a second copy anyway.

## Not ready to test yet

- **`npm run play -- 02`, the journey player for 02.** It plays the demo home from the website to booking, step by step,
  with Back and Reset. 02 still holds its old story until it is reset and rebuilt. That waits for SpaceCraft to trace
  the shared plan and make the three options (Spacecraft Mini). The plan is in
  [Booking-to-Production.md](Booking-to-Production.md).
- **Measurement, masking and production.** They're the next phases in the same plan.

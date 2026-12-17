# Discount system: spec

*PD's prototype, on his Mac. It is not a HomeLane system or a HomeLane document. Draft of 10 Nov 2026 for PD's review. Every number in it is a placeholder to be set in the tool, never a fact about HomeLane's policy. What V2 is and how it is built: [prd.md](prd.md) and [technical.md](technical.md).*

**The idea.** V2 already holds the price and the margin floor as rows in a price version. This adds the discount: how much a customer gets by default, how much more a salesperson may give, who may give it, and who must approve the rest. V2 is the one master for the rules and for the record of every discount given.

Terms used below:
- **Offer.** The existing price policy: the MRP struck out, with a default discount per class on an order at or above a threshold, and a smaller one under it. Set in the price version today.
- **Standard discount.** What every customer gets from the schedule, with no approval.
- **Additional discount.** Anything a sales person gives beyond the standard discount. It draws on their quota, or it needs approval.
- **Quota.** A fixed amount of additional discount a person may give in a period.
- **Authority.** The most additional discount a level may approve on one quote.
- **Floor.** The margin floor on each unit, set in the price version. A discount never takes a unit under it unless a rule says who may, and that is PD's call.

---

## Why

- **Situation.** Sales champs give discounts at the storefront and through Homebook. The offer fixes the default. Beyond it, nothing in the tools says how much a person may give or who must agree.
- **Complication.** A discount asked for on the floor is decided by phone or chat, with no limit on the person, no record, and no check against the margin on that quote.
- **Question.** Can V2, which already holds the price and the floor, also hold the discount rules and the approval ladder, so that every discount is inside a limit or has a named approver?
- **Answer.** Yes. Four parts, all configured in V2: a schedule (standard discount by quote value), an authority ladder, quotas, and a request flow that rolls up Sales Champ to Manager to Business Unit Head to SVP Business.

---

## Who

| Level | Who | Gives alone | Approves |
|---|---|---|---|
| 1 | Sales Champ | the standard discount, plus their quota | nothing |
| 2 | Sales Manager or Business Manager | their own quota too | requests up to their authority |
| 3 | Business Unit Head | their own quota too | requests up to their authority |
| 4 | SVP Business | their own quota too | requests up to their authority, or beyond it only where a rule lets them |

**The Sales Champ never signs in to V2** (PD, 10 Nov 2026). A champ is a person record in the org tree (who they report to, their quota, their scope) kept by an Admin, with no role, no sign-in and no screen. They ask and see the answer in Homebook (Roster) and SpaceCraft, which call V2 for them. V2's screens are for the managers who approve and the people who set the rules.

Each person sits in a tree (reports to) and in a scope (city, business unit, brand). A request goes to the lowest manager above the requester whose authority covers it, then up, as below. Nobody approves their own request.

---

## The four parts

### 1. Schedule: the standard discount, by quote value

- A table of **value bands**, in rupees of MRP, giving each class's standard discount. For example: under a threshold a reduced band, above it the full band, with further steps for larger orders. The numbers are placeholders.
- Per class (modular woodwork, appliances, services and so on), as the offer is today, so the existing offer's bands are the first rows.
- **Intelligent** here means the discount moves with the quote: a larger quote earns a larger standard discount, up to a cap, and is **capped by the floor of each unit on that quote**. The engine already works out each unit's margin, so the standard discount for a quote is the schedule's value, lowered where a unit would fall under its floor. Sales sees only the percent they may give, never a cost or margin.
- Held as rows of a new `discount` layer in the price version: changed in New, checked, approved and published like a cost.

### 2. Authority: a layer cap and a person cap

Approval authority is **dual** (PD, 10 Nov 2026): a cap for the layer and a cap for each person, and the lower of the two applies.

- **Layer cap.** One row per level: the most additional discount that level may approve on one quote, as a percent of MRP and as a cap in rupees, whichever is lower.
- **Person cap.** A manager's own maximum, set by the person above them (or an Admin), never above their layer's cap. A new manager starts at the layer cap unless one is set. A cap may be a percent, a rupee amount, or both.
- **Every manager can hold their own settings** (PD, 10 Nov 2026): a manager's cap, and later their quota, their routing and their SLA, are variables set per person, not one number for a level. The layer's values are the defaults a new manager starts on. The **master**, a person holding the `discount.manage` capability (Admin by default), edits any manager's variables in V2, each change logged with the old value and undone from Activity. A person never raises their own cap.
- **Effective limit** on a quote = the lowest of the layer cap, the person's cap, the quote's headroom before the floor, and (if on) their quota left.
- The ladder is checked on every version: authority never falls as you go up, no person cap is above its layer's, and no level's limit takes a unit under its floor unless the **floor override** rule names that level.
- Placeholder shape: Champ 0, Manager a few points, BU Head more, SVP most. The values are PD's to set.

### 3. Quota

- Each person has a **quota**: an amount of additional discount, in rupees of discount, per period (month by default).
- Drawn down when they give additional discount under their own limit. Never below zero.
- **Allocation.** A manager holds a pool and allocates part of it to the people below. A top-up is a recorded transfer from the manager's pool, not an edit.
- **Rollover.** Whether unused quota carries over is a rule (placeholder: no).
- Quota amounts are rules in the price version; what has been used is state in V2's ledger.

### 4. Request flow

1. **Ask.** A champ asks, in Homebook, on a quote: quote id, the discount wanted (percent and rupees), a reason from a short list plus free text.
2. **Check.** V2 checks it at once: is it inside their quota (then it is granted, with no approval), inside the floor, and which level could approve it.
3. **Route.** It goes to the lowest manager in their chain whose authority covers it. If that manager's authority is not enough, they escalate, or V2 routes it straight to a level that can (a rule).
4. **Decide.** The approver, signed in to V2, can approve, decline, or counter with a lower amount. A decline needs a reason.
5. **Apply.** An approved discount is a **grant** on that quote version, with an expiry (placeholder: 7 days) and the quote value it was granted at. If the quote changes by more than a tolerance, the grant is checked again.
6. **Record.** Every step is a row in the ledger: who, what, when, and which rule decided. It shows in Activity and is undone like any change while it is not yet applied to a signed quote.
7. **Time out.** A request not decided within its SLA is escalated to the next level and flagged.

---

## What is master here, and what is state

| | Where | Held as |
|---|---|---|
| Schedule, authority, quota amounts, SLA, expiry, floor override | V2, price version | rows of the `discount` layer: New, Latest, Old, checked, published |
| People, levels, who reports to whom, scope, person caps | V2 | an org tree on the Admin screen, with the existing roles and four-eyes rule; a champ is a record with no sign-in |
| What each person has used, requests, grants | V2 | its own tables (a ledger), not in the price version: they change all day |
| The quote and the customer | Homebook (Roster) and SpaceCraft | they ask V2 and show the answer |

Homebook and SpaceCraft never hold a discount rule. They ask V2: what may this person give on this quote, request more, and apply a grant. A saved quote keeps the prices and discounts it was made at, as the rest of the system does.

---

## The V2 screens

A **Discounts** screen under Pricing, with tabs:
- **Schedule.** The value bands by class, with a **simulator**: pick a sample quote and see the standard discount and the headroom before the floor.
- **Authority.** The ladder, one row per level, with the checks it passes.
- **Quotas.** Each person's quota, used and left (champs included, as records), and the pool each manager holds.
- **Org.** The tree of who reports to whom, with each person's level, scope and cap (on Admin).
- **Requests.** The inbox for the signed-in manager: what waits for them, how long, and the quote value. There is no champ view: a champ sees their request in Homebook.
- **Ledger.** Every grant and decline, filterable by person, level, city and period.

The rules (schedule, authority, quota, SLA) are put in New, checked and published like any price row. The requests and quotas run live and are not versioned.

---

## The API Homebook and SpaceCraft use

Over V2's token, as the feed does today:
- `GET /api/discount/entitlement`: for a person and a quote value, the standard discount, the quota left, the most they may give alone, and the level that would approve more.
- `POST /api/discount/requests`: ask, made by Homebook for the champ it names (a champ has no V2 sign-in; the call is a script under the token and the ledger records it as raised by that champ through Homebook).
- `GET /api/discount/requests/:id`: status, for the quote to show.
- `POST /api/discount/requests/:id/decide`: approve, decline or counter (the approver's own sign-in, not a script).
- `GET /api/discount/grants?quote=`: the grants a quote carries, with expiry.

A customer sees a discount, never the margin, the quota or the approval.

---

## Later: persona and conversation signals, read by a prompt pipeline

The question this answers (PD, 10 Nov 2026): from the persona and the surroundings of the conversation, does **this customer need more discount to convert**, or are they **sold at the current quote and fine with less**? The ASR Stack already captures the conversation and sends V2 the persona and the surroundings; V2 builds the **inbound feed**, a **prompt pipeline** that reads them, and **evals** that say whether the reading is right. V2 never captures a conversation.

**What comes in.** For a quote or a customer (Homebook's customer id), a small structured set from the ASR Stack, each with its source, a time and the call it came from. Examples of the shape, to be agreed with the ASR Stack: a persona label, the surroundings (the home being bought, the stage of the decision, who decides, a stated budget, a competing offer, a timeline, objections raised, how the customer reacted to the quote). Only the named fields come in, never a transcript.

**The prompt pipeline.**
1. **Validate and store.** The feed is checked against a fixed schema and stored as input, labelled with its origin. Unknown fields are dropped.
2. **Read.** A prompt (V2's own Claude key, under its spend cap, like the agents) takes the signals plus the quote's value and its **headroom** (how far the discount can go before each unit's floor, never a cost) and returns a fixed JSON: `lean` (`needs_more`, `holds_at_quote`, or `unclear`), a `confidence`, the signals each reason rests on, and a **suggested range of extra points** inside the headroom. It never returns a price or a margin.
3. **Hold as an AI read.** The result is stored as the AI's reading, not a fact, with the prompt version and the model. A person's call outranks it.
4. **Use as a lever.** Within the caps. By default it only changes the **suggestion** shown to the approver with a request, and what the champ is told they may ask for. A rule that lets it move the discount itself, within the layer cap, the person cap and the unit floors, is switched on by PD.

**Evals, before the lever is trusted.** The pipeline is only as good as it is measured.
- A **golden set** of past conversations with their outcome: the signals as the ASR Stack would have sent them, and what actually happened (converted at which discount, or lost). Real labelled cases come from the ASR Stack and Homebook's history. Cases written by hand are marked synthetic, test the plumbing only, and are never reported as accuracy.
- **What is measured.** Agreement with the outcome per lean; the two costly errors separately (reads `holds_at_quote` and the deal was lost, reads `needs_more` and it would have closed at the quote, which leaks margin); calibration of the confidence; stability across repeated runs; and that no cost, margin or personal detail appears in any output.
- **How it runs.** A person runs it (`npm run eval:discount`, which spends from the Claude key and prints the cost first), like the visitor chat's eval. Offline tests with a scripted model check the plumbing and the schema in every run, spending nothing.
- **A prompt change is a version.** It is evaluated against the same set before it replaces the one in use, and the result is kept.
- **Until real labelled cases exist**, the lever stays on suggestion only and the spec claims no lift from it.

---

## Rules that must always hold

- A discount never takes a unit under its floor, unless the floor override names the approver's level (off to start).
- Nobody approves their own request, and an approver's authority is never above the ladder's row for their level.
- No discount is given beyond the lower of the layer cap and the person cap.
- A quota never goes below zero. A grant is never larger than its request.
- Every discount given has a ledger row naming the rule or the person who allowed it.
- A change to a rule goes through New, its check and an approver, as any price row does. Switching a rule on is PD's.
- A Sales Champ never signs in to V2. Margin is never shown to a sales role, and the discount a customer sees is the only number on the customer's papers.

---

## Intelligence, in order of what is real

1. **Built from what V2 knows now:** the standard discount by quote value, and the headroom before each unit's floor, from the engine's costs.
2. **Next:** suggest an amount to ask for, from the quote's value and headroom; flag a request that is out of pattern against the person's past.
3. **Only with data we do not have yet:** win rate by discount, or what discount closes a deal. V2 has no such data, so this is not built or claimed. A leakage report (discount given against the schedule, by person and city) is the first use of the ledger once it fills.

---

## Build, step by step

Each step ends with tests that pass, the screens checked in the browser, on a copy of the store first (a price version change is checked there), and the release gate green.

| Step | What | Done when |
|---|---|---|
| 0 | **PD decides** the open questions below | the numbers and rules are written down |
| 1 | **Built 10 Nov 2026.** **People and levels:** an org tree (reports to, level, scope, person cap) on Admin; the manager roles (Sales or Business Manager, BU Head, SVP Business); champs as records with no sign-in | each person has a level and a manager; the tree is checked (no loops, one top); a champ cannot sign in |
| 2 | **Built 10 Nov 2026.** **Schedule:** the `discount` layer, the value bands by class, the engine's standard discount for a quote, capped by each unit's floor, and the simulator | a sample quote shows its standard discount; a version whose band breaks a floor fails its check |
| 3 | **Built 10 Nov 2026.** **Authority and quota rules:** the layer caps, person caps and quota amounts as price-version rows, and the ledger tables for use and allocation | the ladder check passes; quota use and top-ups are recorded and never go negative |
| 4 | **Built 10 Nov 2026.** **Requests and approvals:** ask, route, approve, decline, counter, escalate, expire, and the Requests screen | a request from a champ rolls up to the right level and ends in a grant or a decline, with the ledger complete |
| 5 | **V2 side built 10 Nov 2026; Homebook and SpaceCraft side waiting on PD (the token).** **API and Homebook:** the entitlement, request and grant calls; Homebook shows the status and applies a grant; SpaceCraft prices at standard and applies a grant | a quote in the Homebook sandbox gets a grant and keeps it; a customer sees only the discount |
| 6 | **Signals and intelligence:** (6a) the `signals` inbound feed for the ASR Stack's persona and surroundings; (6b) the prompt pipeline that reads them into a lean and a suggested range; (6c) the evals, run by a person, with the golden set; (6d) the lever, on suggestion only until the evals say otherwise; headroom and suggested amount in the request, the leakage and turnaround report, and an agent that proposes rule changes for a person to approve | the report reads the ledger; the agent only proposes |
| R | **Detailed RBAC** ([rbac-v2.md](rbac-v2.md)): resource-and-action permissions, scopes by city, unit, brand and team, a role builder, access reviews. Starts after steps 2 to 4 (the discount module's real permissions) | roles are built from a matrix and tested against it |
| 7 | **Hardening:** concurrency on quotas, the release gate and the story test with a discount, and the specs and ER page | `npm run release` and `npm run test:story` pass |

**How step 4 works, and the choices it made** (placeholders and my calls, not PD's decisions; each is a line to change):
- **A request is made by a script under the write token** (Homebook, for the champ it names); a person signed in cannot make one, and a script cannot decide one. `POST /api/discount/requests`.
- **Inside the champ's own limit it is granted at once.** Their own limit is their quota left, held to the floor. A manager's own request always goes up: nobody decides their own.
- **Routing** is the flow rule's: `lowest_able` (the lowest manager above them who can sign in and whose limit on this quote covers it) or `direct_first` (the direct manager, who passes it up). A manager who cannot sign in is skipped. If no one covers it, the request is refused, and the refusal is a row in the ledger with the most anyone could give.
- **A quote with a line of no known cost is refused**, because its floor cannot be held (step 3's caveat). So is an ask past the room before the floor.
- **An approval draws the approver's quota**, not the champ's. A counter is an approval at a lower amount; the requester asks again if it is not enough.
- **A decision is limited by the approver's limit on that quote at that moment** (their level, their cap, the floor room, their quota left). A decline needs a reason.
- **A grant** records the amount, the quote value it was made at, who gave it, whose quota paid and for which period, and an expiry. If the quote moves by more than the tolerance, it is checked again. One not applied before it expires ends, and its quota goes back to the period it was drawn from. The master may end one earlier, with a reason.
- **SLA:** past its time a request goes up to the next manager who can sign in and covers it, flagged. At the top it stays, flagged, with its time started again. A sweep runs every five minutes in the write queue.
- **The flow rule** (routing, hours, days, tolerance, the reasons a champ can pick) is a `flow` row of the discount layer, put in New like the others. Until one is published, requests use placeholder numbers and the screen says so.
- **Costs stay inside.** The quote as priced, with its costs, is kept on the request and never sent: the list, the detail and the ledger carry amounts and names only.
- **Not in this step:** Homebook calling these routes and showing the status (step 5), an entitlement call, and undoing a decision from Activity (a grant is ended by the master instead).

### Step 5, the V2 side (built 10 Nov 2026)

- `POST /api/discount/entitlement` `{member, lines, quote?}`: the standard discount (percent and rupees), the most the person may give alone, what binds it (floor, level, cap or quota; never the cost behind it), quota left, and the active grants on the quote. A quote with a line that can't be priced or costed says `unchecked` and allows 0, so nothing is given on a floor V2 can't hold.
- `POST /api/discount/grants/:id/check` `{value}`: whether the grant still holds at the quote's value now (tolerance).
- `POST /api/discount/grants/:id/apply` `{quote, value, ref}`: uses a grant once, on its own quote, while it is active, unexpired and within tolerance; `ref` is what used it (a SpaceCraft design or a Homebook quote version). The same ref again gives the same answer; another ref is refused. Logged as `discount.apply`.
- All three are for scripts under the write token only; a person's sign-in gets 403.
- Tests: `packages/server/test/discount-apply.test.ts`.

**Not built, and why:** Homebook's server and SpaceCraft call these with V2's write token, so a credential would cross from V2 into two other projects. How that token is held (Homebook reading V2's `.data/token` at run time, or a copy in `~/.protos/`) is PD's call. Homebook has no discount screen today, so its status panel and Apply are new work in a busy folder; SpaceCraft's change must stay behind the V2 catalogue pick and out of the deployed build. Both go through `npm run release`.

Steps 1 to 4 live in V2 alone. Step 5 is the first one that reaches Homebook and SpaceCraft, so it goes through the release gate.

---

## Open decisions for PD

1. **Quota unit and period:** rupees of discount or points of discount; per month, quarter or per quote; does unused quota roll over?
2. **The ladder numbers:** the limit at each level, in percent and in rupees, and whether each has a rupee cap.
3. **What the schedule covers:** woodwork only, or every class; and whether the standard discount and an additional one stack up to a total cap.
4. **The floor:** can any level go under a unit's floor? If so, which, and does it need a second person? (Default in this spec: no.)
5. **Routing:** does a request always go to the direct manager first, or straight to the lowest level that can approve it?
6. **SLA and expiry:** how long a manager has to decide, and how long a grant lasts.
7. **Scope:** do limits differ by city, brand or business unit, and who is in each business unit?
8. **Who sees what:** may a champ see their quota left, and may a manager see the team's?
9. **Existing offer:** does the offer's bands, with its threshold step, stay as the standard discount's first rows, as this spec assumes?
10. **Signals:** which signals the ASR Stack will send, and whether a signal ever moves the discount itself or only the suggestion.
11. **Person caps:** who sets a manager's cap, the person above them or an Admin; and whether a cap may be raised for one quote.
12. **Switching on:** the first rules start off, as the approval policy does. Which does PD want on first?

# Homevista OMS: Information Architecture v2

**Status:** Applied in `oms-console/`. Every roster and threshold is `[ASSUMED]` until ops confirms.

---

## 1. The principle

Shneiderman's information-seeking mantra, written for visualisation and true of every operations tool since: **overview first, zoom and filter, then details on demand.** Every level of this system answers one question and offers exactly one way down and one way back up.

| Level | Question it answers | Way down | Way back |
|---|---|---|---|
| Portfolio | How is the business doing, and where is it hurting? | City, PM, designer, stage, reason | none, this is the top |
| City | Same question, one city | PM, designer, homes | breadcrumb to portfolio |
| Person | How is this PM's or designer's book? | a home | breadcrumb to city |
| Home | Will it land, and if not why? | a trade | breadcrumb to person |
| Trade | What happened here and what is the defined response? | none, this is the bottom | collapse the row |

**Every number is a door.** A count on the overview is a link to the filtered list that produced it. A row in a list is a link to the thing it summarises. Nothing is a dead end.

**The breadcrumb is the map.** It shows the path taken (Homevista › Mumbai › Chetan R. › Nikhil Banerjee) and every segment is a link. That is how you come back out fully from any rabbit hole, and it is also how you learn the hierarchy without being taught it.

## 2. Roles and scope

A role is a landing page, a navigation set, a default device, and a **scope**: the slice of the book the person is allowed to see. Scope is applied in the data layer, not the UI, so a filter cannot leak what a role should not see.

| Role | Scope | Lands on | Navigation | Device |
|---|---|---|---|---|
| Leadership | all cities, all brands | Portfolio overview | Overview · Cities · Homes · Exceptions · Project managers · Designers | laptop |
| City head | one city | City overview | Overview · Homes · Exceptions · Project managers · Designers | laptop |
| Order Desk | all cities (central function) | Homes, ranked by risk | Homes · Exceptions · Overview | laptop |
| Project manager | one city, own homes | My homes | My homes · Exceptions | **phone** |
| Designer | one city, own homes | My designs | My designs · Homes | laptop |

**Rule you gave, encoded:** a PM or a designer works one city. The roster maps each person to a city and the scope is derived from it, so a PM cannot be shown, or search for, a home elsewhere. Leadership drilling into a city sees that city's people; a city head asking for another city gets their own.

`[ASSUMED]` The Factory role (production queue, dispatch planning) is not modelled yet. It is the obvious sixth role and the schema already carries what it needs.

## 3. The shell

Hub and spoke with a spine:

- **Left panel**, collapsible to an icon rail, listing only the sections this role has. On a phone it becomes a drawer behind the menu button.
- **Top bar**: menu, breadcrumb, search (⌘K), today's date.
- **Content**: one question per screen. Summary above detail, always.

The demo strip above the shell (View as, Laptop or Phone) is a prototype control, not product UI. In production the persona comes from login and the device from the device.

## 4. Mobile rules

The project manager reads this on a phone, on a site, with dust on the screen. Leadership and design read it at a desk. So the same system has to survive both, and the rule is **reflow, never remove information the role needs.**

- Layout responds to the app's own width (container queries), so the phone preview is faithful and a real phone behaves the same.
- Tables become stacked cards below about 760px. The ranked number stays first.
- The PM view becomes list, then home, then back. Not side by side.
- The timeline keeps the bars and the "where it stands" column; the planned-window column folds into the tooltip.
- Touch targets are at least 40px in the phone layout. Keyboard accelerators stay for the desk.

## 5. What each overview shows

Portfolio and city share one screen, differently scoped:

1. **Verdict tiles**: active homes, on track, at risk, breaching, handover in the next 7 days, open P1 exceptions, unconfirmed plans, in design. Each tile links to the filtered Homes list.
2. **Where homes are**: count per stage, with how many are late in each. Tells you which trade the business is currently stuck in.
3. **Why they are stuck**: open exceptions by reason code, ranked. Links to the exception queue filtered to that reason.
4. **By city** (portfolio only): active, breaching, on-time percentage, top reason. Links to the city overview.
5. **Project managers**: ranked by breaching homes. Links to their book.
6. **Design queue**: homes not yet released to production, and how many are past their release date, per designer.
7. **Handover this week**: the homes due, with their predicted date beside the promise.

## 6. Sources

- Shneiderman, *The Eyes Have It: A Task by Data Type Taxonomy for Information Visualizations* (1996), the overview, zoom and filter, details on demand mantra.
- Hub and spoke navigation with a "back to hub" on every spoke, per the enterprise IA literature.
- Vertical collapsible navigation as the pattern that scales with an information architecture rather than fighting it.
- Role-specific interfaces in field operations software: one dashboard for everyone produces cognitive overload and low adoption; role-appropriate views cut onboarding to hours.

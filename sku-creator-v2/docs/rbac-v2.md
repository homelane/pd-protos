# Detailed RBAC: spec

*PD's prototype, on his Mac. It is not a HomeLane system or a HomeLane document. Draft of 10 Nov 2026 for PD's review. Roles and the discount system that needs them: [discount-system.md](discount-system.md).*

**The idea.** PD asked for "a very detailed RBAC so that we can create more roles and give more permissions based on the people who are getting enabled on the application." V2 has role-based access today. This makes it fine-grained enough to onboard new teams (sales managers, procurement, factories, finance) by building a role from a list of permissions, scoped to the cities, units, brands and teams they work in, with a record of who may do what and why.

---

## What exists today

- **23 capabilities** in 5 groups (See, Make, Approve, Undo, Admin), such as `see.costs`, `items.draft`, `prices.publish`, `people.manage`. A role is a set of them.
- **13 roles**: Admin, Approver, Creator, Core design, Procurement, Category, D2M, Pricing, Viewer, Agent, and the three discount manager roles. Admin holds everything.
- **One role per person.** A sign-in by name, an optional passcode, sessions ended when a person is switched off.
- **Category scope.** A role's item work can be held to some categories.
- **Four eyes.** Nobody approves their own work unless their role holds `approve.own`.
- **No privilege escalation.** Nobody gives a role that does more than their own.
- **Costs are a capability.** A Viewer is never sent a cost; the server checks on every read and write.
- **Roles and people are rows** in the store, each change logged and undone from Activity. A role can be built on the Admin screen.

## What is missing

1. **Capabilities are coarse.** "Make" covers items, masters, costs and policy as a few switches; there is no "view the Offers rules but not change them", or "edit cities but not brands".
2. **Scope is one dimension.** Category only. Nothing holds a role to a city, a business unit, a brand, a price class, or "my team and below" (which the sales hierarchy needs).
3. **One role per person.** Someone who is both a Category lead and a Pricing approver needs a role made for the pair.
4. **No data-level rules.** Costs are all or nothing. There is no "margin but not buying price", or "my own city's lists only".
5. **No time limits.** A permission cannot be given for a week or for a project and expire.
6. **Roles change without a check.** Changing a role's permissions takes effect at once and is only logged. There is no "who now has this permission" view and no review.
7. **No role templates.** A new team's role is built from a blank list.
8. **Scripts and agents** act under a token or an agent name with broad reach; their permissions are not shown in the same place as people's.

---

## The model

### Permissions: resource and action

A permission is `resource.action`, for example `offers.view`, `offers.edit`, `offers.publish`, `lists.edit`, `discount.approve`, `org.edit`. A resource is a screen or a layer of the catalogue (items, masters, costs, policy, price lists, offers, rules, discounts, org, people, roles, versions, agents, activity, drawings, factory files). The actions are `view`, `create`, `edit`, `approve`, `publish`, `retire`, `undo`, `manage`.

- The 23 existing capabilities become **named bundles** of these, so nothing that works today breaks.
- Every API route and every screen is tied to one permission, in one table, so the matrix below can be generated and tested.

### Scopes

A role's permission can be narrowed by any of:
- **Category** (as today).
- **City** and **brand** (the price lists' own axes).
- **Business unit.**
- **Team**: the person's own reports, and below them, from the sales organisation.
- **Price class** (modular, appliances, services).

A scope is a list; empty means all. A person's effective scope is the **intersection** of their role's scope and anything their assignment narrows further.

### Data-level rules

- **Field levels** for the pricing data: nothing, price only, margin only, cost. A role holds one level per resource. Costs show only as a margin where the role holds that.
- **Own versus all** for requests and grants: a manager sees their own team's discount requests, a head sees their unit's.

### More than one role

A person holds a **list of roles**; the effective permission is the union, and the scope is the union of the scopes for each permission. The assignment records who gave it, why, from when and to when.

### Time-limited grants

A role or a permission can be given with an end date. When it ends the person drops back automatically, and the end is logged.

### Delegation, with a check

- Nobody gives a permission, a scope or a role beyond their own (as today).
- A change to a role that **adds** a permission, or to a person's roles, can be put through a second person (a setting, off to start, as the approval policy is). PD's own are always his.
- Four eyes carries over: the permission to approve one's own work is its own and is rare.

### Role templates and the builder

- Templates for each team (Sales manager, Procurement, Factory, Finance, Auditor, Read-only partner), cloned and edited.
- A **matrix** on Admin: permissions down, roles across, filled and edited in place, with a scope column. A change shows **who it affects** before it is saved.
- A role's **impact** view: every screen and API it opens, and every person who holds it.

### Access review

- **Who can do what.** For any permission: every person and agent who holds it, through which role, in which scope.
- **A review report**: people not signed in for 60 days, roles nobody holds, and anyone holding a permission beyond their team's template.
- Anything found is a suggestion for a person; the review changes nothing by itself.

### Tokens and agents

- A script token and each agent are listed with their permissions in the same matrix, and cannot hold what a person's roles cannot.

### What it never does

- Never lets a Sales Champ sign in (PD, 10 Nov 2026). A champ has no role and the roles screen will refuse to make one.
- Never sends a cost to a role without the cost level.
- Never lets anyone, Admin included, change PD's own access without PD's name on it.
- Never sets a passcode for PD.

---

## Build, step by step

Each step is tested against a generated permission matrix, checked in the browser, and kept to a copy of the store when it touches roles or people.

| Step | What | Done when |
|---|---|---|
| R0 | **Permission table.** Every route and screen tied to one `resource.action`; the 23 capabilities become bundles of them | a generated matrix equals today's behaviour for every existing role |
| R1 | **Scopes.** City, brand, unit, team and price class on a role's permission, with the intersection rule; the team scope from the sales organisation | a manager sees and approves only their team's requests; a city-scoped role cannot read another city's lists |
| R2 | **Several roles and time limits.** A person holds a list; assignments carry from and to dates | the union and the expiry are tested, including a person who loses a role mid-session |
| R3 | **The builder.** The matrix screen, templates, clone, and the impact view before saving | a role is made from a template, edited and saved, with the affected people shown |
| R4 | **Field levels.** The pricing data's cost, margin, price and nothing levels | a role at "margin only" is never sent a cost, tested on every route that returns one |
| R5 | **Review and approvals.** Who-can-do-what, the review report, and an optional second person for adding a permission | a permission change through the second person is applied once and logged |

**Order.** The discount module needs only `discount.manage` and `discount.approve` and the team scope, so R0 and the team scope of R1 are done with its steps 2 to 4. The rest of RBAC comes after the discount module's basics are built, because the real permissions it needs then shape the matrix. If PD would rather do RBAC first, R0 to R3 can go ahead of discount step 2 at the cost of delaying the schedule.

---

## Open decisions for PD

1. **Who is the master** of the discount settings: Admin only, or Admin and the Pricing team?
2. **More than one role per person**: allowed, or one role plus scoped extras?
3. **Second person on a permission change**: on from the start, or off like the approval policy?
4. **Time limits**: wanted from the start, or later?
5. **Which new roles first**: the discount managers are in; which others (Procurement leads, Factory, Finance, an Auditor)?
6. **Field levels**: is "margin only" a level that sales managers should get, or do they see nothing of cost or margin?

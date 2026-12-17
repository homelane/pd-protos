# SKU definition schema

The source of truth is `db/schema.sql` (PostgreSQL 16+, runs on PGlite locally). This note explains the shape and the rules.

## Shape

```
product_line ─┐
category ─────┤ (tree; codes like kitchen.kitchen-new-modules)
              ▼
             sku ──────────────┬── reference_doc ──── asset (files, by sha256)
  code, kind, status,          │        ▲
  current_version_id           │        │ cited by
              │                │        │
              ▼                │   field_evidence (one row per stated value)
         sku_version ──────────┴── agent_run (every AI / heuristic run)
  version_no, state,
  generator_key, mount,
  width/depth/height_mm,
  placement, geometry, pricing
              │
   ┌──────────┼───────────┬─────────────┬───────────────┐
   ▼          ▼           ▼             ▼               ▼
sku_parameter sku_material_slot  sku_hardware  sku_interface  sku_version_asset
 (ranges)      └ sku_slot_option  (brand,       (provides /    (model, thumbnail,
               (finish / shade)    component)    requires)      plan, dxf ...)

Vocabulary: finish, shade, material, hardware, interface_type
review_event: who did what to which version, and why
```

**Identity vs definition.** `sku` is the stable thing (code, kind, commercial status). `sku_version` is a numbered, immutable definition. Changing a published SKU means a new version; the old one stays as it was.

**Typed where it matters, JSON where it varies.** Dimensions, kind, state, mount and pricing model are columns (they are filtered and checked). Placement rules, the model transform and pricing rates are JSON objects, because they differ by kind.

## The four kinds

| kind | geometry comes from | required to publish |
|---|---|---|
| parametric | `generator_key` + parameters | generator; W/D/H (derived from defaults automatically) |
| hosted | `generator_key` + host parameters (room size) | generator |
| fixed | uploaded GLB, or a proxy generator | W/D/H, each with evidence; a model or a proxy |
| surface | a finish slot | at least one finish option |

`kind` cannot change after creation (trigger `guard_sku`).

## Two lifecycles

- **`sku.status`** is commercial: `draft → current → discontinued / archived`. Only `current` SKUs reach the room builder.
- **`sku_version.state`** is authoring: `draft → in_review → published → superseded`. A reviewer can send `in_review` back to `draft` with a comment.

Partial unique indexes allow **one published** and **one open** (draft or in review) version per SKU. `publish_sku_version()` supersedes the old live version and points `sku.current_version_id` at the new one in one transaction. "Latest version wins" is structural, not a convention.

## Evidence

`field_evidence` holds one row per stated value: `width_mm`, `pricing`, `param.width_mm`, `interface.cutout.built-in-oven.requires`, `spec.capacity_l` and so on. Each row says:

- where the value came from (`reference_id`, `locator`, `quote`)
- how it got there (`method`: `ai_extracted`, `heuristic`, `manual`, `derived`, `default`)
- whether a person has checked it (`confirmed_by`, `confirmed_at`)

No row means **not stated**. That never means "not compatible". Values from Claude or the pattern matcher cannot be published until someone confirms them. Spec facts that have no column (capacity, weight, power) live here as `spec.*` rows, with their sources.

## Fitting SKUs together

`interface_type` names a fit (`cutout.built-in-oven`, `cutout.hob`, `cutout.sink`, `niche.refrigerator`) and the dimensions compared (`spec_keys`). A SKU `requires` or `provides` it in `sku_interface`. `v_interface_match` joins them dimension by dimension: a provider fits when `provides[k] >= requires[k]` for every key. Parametric SKUs derive what they provide from their geometry (the tall unit's niche), so it can't drift from the drawing.

## Rules enforced by the database

| rule | where |
|---|---|
| published / superseded versions are immutable, children included | `guard_version`, `guard_version_child` |
| a published version cannot be deleted | `guard_version` |
| publish only from review, only with zero errors | `submit_sku_version`, `publish_sku_version` → `validate_sku_version` |
| AI / pattern values need human confirmation | `validate_sku_version` (`E_UNCONFIRMED`) |
| every stated dimension has evidence | `validate_sku_version` (`E_NO_EVIDENCE`) |
| at least one reference per SKU | `validate_sku_version` (`E_NO_REFERENCE`) |
| parameter defaults inside their ranges; enum defaults among options | `validate_sku_version` |
| default shade is an allowed option | `validate_sku_version` |
| only current SKUs, live versions reach the feed | `v_catalogue` |

`validate_sku_version(id)` returns `(level, code, field, message)` rows. The creator shows them as its checklist, so the UI and the database never disagree about what "ready" means.

## Units and money

Millimetres for every dimension, INR for every price. Pricing rules multiply geometry **metrics** (`length_rft`, `area_sqft`, `cove_rft`, `lights` ...) that each generator reports, so a false ceiling is priced per sq ft of board, per running foot of cove and per light point, from the same geometry that draws it.

## Moving off PGlite

The schema uses only core Postgres (enums, JSONB, generated columns, PL/pgSQL, partial indexes, `unique nulls not distinct`). Point the server at RDS Postgres 16+ and apply the same file. Add `pgvector` later for similarity search over references and SKUs.

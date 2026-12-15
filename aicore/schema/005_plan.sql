-- AICore 005: floor plans. SpaceCraft's confirmed plans, each in the library it lives in (v3 and v4 keep their own
-- copies and learn apart). A plan has versions; each version has rooms and openings. Lengths in mm from the plan's
-- top-left corner (SpaceCraft stores feet). Rooms have no id in SpaceCraft: a room is its index and label in a version.

create table floor_plan (
  id            text primary key,                -- 'plan:v3:plan-whatsapp-image-…-lbr53'
  tenant_id     text not null references tenant(id),
  library       text not null,                   -- source_system of the library: spacecraft-v3, spacecraft-v4
  plan_key      text not null,                   -- SpaceCraft's plan id
  name          text,
  bhk           text,
  society       text,
  city          text,
  sqft          numeric,                         -- inside area
  source        text,                            -- trace (from a customer's drawing), drawn, template
  template_id   text,
  fingerprint   text,                            -- sha of the uploaded drawing, to know the same file again
  current_version integer,
  src_system text not null, src_ref text, src_hash text, run_id bigint, raw jsonb,
  unique (library, plan_key)
);
comment on table floor_plan is 'A confirmed floor plan in a SpaceCraft library: traced once from the customer''s drawing (or a template), checked, and reused for every design on it.';

create table plan_version (
  id            text primary key,                -- 'planv:v3:<plan>:<n>'
  plan_id       text not null references floor_plan(id),
  version       integer not null,
  at            timestamptz,
  sig           text,                            -- the rooms' and openings' rounded geometry: same sig, same plan
  room_count    integer,
  src_system text not null, src_ref text, src_hash text, run_id bigint,
  unique (plan_id, version)
);
comment on table plan_version is 'One version of a floor plan. A design records the version it was made on.';

create table plan_room (
  id            text primary key,                -- 'room:v3:<plan>:<version>:<index>'
  plan_version_id text not null references plan_version(id) on delete cascade,
  idx           integer not null,                -- SpaceCraft's index (openings point at it)
  label         text not null,                   -- Kitchen-1, M. Bedroom, Living Cum Dining (not always unique)
  rtype         text,                            -- living, kitchen, bed, toilet, stoilet, utility, passage, balcony, vestibule, service, dress
  role          text,                            -- living, foyer, kitchen, bed1-3, dress
  grp           text,                            -- rooms drawn in parts share a group
  x_mm integer, y_mm integer, w_mm integer, h_mm integer,
  area_sqft     numeric,
  services      jsonb,                           -- the room's decor services in the plan as drawn
  src_system text not null, src_ref text, src_hash text, run_id bigint, raw jsonb,
  unique (plan_version_id, idx)
);
comment on table plan_room is 'A room in a plan version, as a rectangle in mm from the plan''s top-left corner.';

create table plan_opening (
  id            text primary key,                -- 'opening:v3:<plan>:<version>:<n>'
  plan_version_id text not null references plan_version(id) on delete cascade,
  idx           integer not null,
  room_idx      integer,                         -- plan_room.idx it belongs to
  type          text,                            -- door, window
  side          text,                            -- T, B, L, R of the room
  offset_mm integer, width_mm integer, sill_mm integer, head_mm integer,
  flags         jsonb,                           -- slide, open, passage, hinge, swing, leaf
  src_system text not null, src_ref text, src_hash text, run_id bigint,
  unique (plan_version_id, idx)
);
comment on table plan_opening is 'A door or window in a room of a plan version.';

create table plan_lesson (
  id            text primary key,                -- 'lesson:v3:<plan>:<room label>'
  plan_id       text not null references floor_plan(id) on delete cascade,
  room_label    text not null,
  learned_at    timestamptz,
  from_home     text,                            -- the SpaceCraft home whose edit taught it
  flags         jsonb,                           -- the brief it was learned under: handleless kitchen, sliding wardrobes, TV style
  unit_count    integer,
  units         jsonb,                           -- the units as laid, relative to the room
  skus          jsonb,
  src_system text not null, src_ref text, src_hash text, run_id bigint,
  unique (plan_id, room_label)
);
comment on table plan_lesson is 'What a plan learned for one room from a designer''s edit: the next design on this plan lays the room this way (when the brief agrees). Current state, replaced when the plan learns again.';

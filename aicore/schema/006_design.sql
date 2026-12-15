-- AICore 006: designs. A design is one option (A, B…) for a home; it has versions:
--   working  the design as last saved in SpaceCraft (a new row whenever its content changes)
--   locked   a quotation version the designer locked in SpaceCraft (a full copy, written once)
--   sent     a design version Homebook received (design.version events: units by code, priced, written once)
-- A version holds its units (cabinets, lofts, closures, counter runs, appliances), loose pieces and the decor of each
-- room. Lengths in mm; positions are the unit's centre in plan coordinates (mm from the plan's top-left corner).

create table design (
  id            text primary key,                -- 'design:v3:<home file>:A', 'design:homebook:<customer>'
  home_id       text not null references home(id),
  library       text not null,                   -- spacecraft-v3, spacecraft-v4, homebook
  home_key      text,                            -- SpaceCraft's home file id
  option_code   text,                            -- A, B…; null for Homebook's chain
  option_name   text,
  is_active     boolean,                         -- the option on screen when the home was saved
  plan_id       text references floor_plan(id),
  plan_version  integer,
  src_system text not null, src_ref text, src_hash text, run_id bigint,
  unique (library, home_key, option_code)
);
create index design_home on design (home_id);
comment on table design is 'A design option for a home in one app: SpaceCraft v3 or v4 (an option of a saved home), or the chain of design versions Homebook received.';

create table design_version (
  id            text primary key,                -- 'dv:<design>:working:<hash>', 'dv:<design>:locked:<n>', 'dv:homebook:<customer>:<n>'
  design_id     text not null references design(id),
  kind          text not null check (kind in ('working','locked','sent')),
  version_no    integer,                         -- locked: the quotation version; sent: Homebook's design version
  homebook_version integer,                      -- for a locked version: the Homebook design version it was sent as
  saved_at      timestamptz,
  catalogue     text,                            -- the catalogue it was priced on ('release 23'; Homebook's catalogueVersion text)
  grade         text,                            -- the starting grade of the design (deriveParams)
  finish        text,                            -- the finish units no style paints take
  kitchen_style text,                            -- style.id
  styles        jsonb,                           -- wardrobe and TV styles by room
  budget_inr    bigint,
  payable_inr   bigint,                          -- what the customer pays for this version, as the app saw it
  list_inr      bigint,
  unit_count    integer,
  piece_count   integer,
  params        jsonb,                           -- every design lever the app used (deriveParams output)
  notes         jsonb,                           -- the space-plan notes
  src_system text not null, src_ref text, src_hash text, run_id bigint, raw jsonb
);
create index design_version_design on design_version (design_id, saved_at);
comment on table design_version is 'A design at one moment: the working state, a locked quotation version, or a version Homebook received. Locked and sent versions never change.';

create table design_unit (
  id            text primary key,                -- '<design_version>:u<seq>'
  design_version_id text not null references design_version(id) on delete cascade,
  seq           integer not null,
  module_id     text,                            -- SpaceCraft's module id: hl_b2s_800, a loft made to measure hl_lf_s_1s_525-d348-t2000, a closure x@y, hlCounter
  sku_id        text references sku(id),         -- the catalogue SKU it is (a loft or closure: the SKU it is made from)
  code          text,                            -- SKU code as the app wrote it
  unit_kind     text not null check (unit_kind in ('cabinet','loft','closure','run','appliance','other')),
  label         text,
  room_label    text,                            -- the room it stands in (SpaceCraft does not store it: worked out from the plan)
  x_mm integer, y_mm integer, rot_deg numeric,
  w_mm integer, d_mm integer, h_mm integer,
  qty           integer not null default 1,
  finish_key    text,                            -- oak, sage…, 'asis' (the catalogue's own look), or ks:<style>:<place>
  style_id      text,                            -- from ks:<style>:<place>
  style_place   text,
  grade         text,                            -- economy, standard, premium, luxe
  brands        jsonb,
  made          jsonb,                           -- which sizes are made to measure {w, h, d}
  price_inr     bigint,                          -- as priced by the app, when it recorded one (sent versions)
  cost          jsonb,                           -- make, deliver, full, as sent
  src_system text not null, src_ref text, src_hash text, run_id bigint, raw jsonb,
  unique (design_version_id, seq)
);
create index design_unit_sku on design_unit (sku_id);
comment on table design_unit is 'A cabinet, loft, closure, counter run or appliance in a design version: what it is, where it stands, its size, finish, style and grade.';
comment on column design_unit.finish_key is 'oak, walnut, sage, blue, graphite (a base finish); asis (the catalogue''s own look); or ks:<style id>:<place> (painted by a kitchen, wardrobe or TV style; join style_shade on style_id and place).';

create table design_piece (
  id            text primary key,                -- '<design_version>:p<seq>'
  design_version_id text not null references design_version(id) on delete cascade,
  seq           integer not null,
  item_id       text,                            -- SpaceCraft's id: w_bed, hlf_…, hla_apl_…, prop_…
  sku_id        text references sku(id),
  room_label    text,
  x_mm integer, y_mm integer, rot_deg numeric,
  accepted      boolean,                         -- in the quote (true) or a suggestion outside it (false)
  is_prop       boolean,                         -- styling only, not priced
  src_system text not null, src_ref text, src_hash text, run_id bigint, raw jsonb,
  unique (design_version_id, seq)
);
comment on table design_piece is 'A loose piece in a design version: furniture, an appliance or a styling prop; accepted ones are in the quote, the rest are suggestions.';

create table design_room (
  design_version_id text not null references design_version(id) on delete cascade,
  room_label    text not null,
  rtype         text,
  services      jsonb,                           -- falseCeiling, lighting, electrical, painting, wallpaper: on or off
  paint         jsonb,
  accent        jsonb,                           -- a feature wall: side, colour, wallpaper
  unit_count    integer,
  src_system text not null, run_id bigint,
  primary key (design_version_id, room_label)
);
comment on table design_room is 'Each room of a design version: its decor services and feature wall, and how many units stand in it.';

-- AICore 009: every design priced by the single design engine (SpaceCraft Alterego/engine) on a catalogue release:
-- the same code the designer's canvas runs, opened from the design record. Kept apart from what the apps saved, so
-- "what it costs today" sits beside "what it was quoted at".

create table engine_price (
  id            text primary key,                -- 'engine:<design_version>:r<release>'
  design_version_id text not null references design_version(id) on delete cascade,
  release_no    integer not null,                -- the catalogue release it was priced on
  list_inr      bigint,
  payable_inr   bigint,                          -- what the customer pays, incl GST
  modules_inr bigint, appliances_inr bigint, furniture_inr bigint, services_inr bigint, design_fee_inr bigint,
  discount_pct  numeric,                         -- the blended discount
  modular_discount_pct numeric,
  margin_held   boolean,                         -- the discount was capped to keep the margin floor
  margin_pct    numeric,                         -- woodwork margin after the discount, before GST
  budget_inr    bigint,
  units_priced  integer,
  undrawn       jsonb,                           -- units or pieces the catalogue no longer has
  saved_payable_inr bigint,                      -- what the app had saved for this version
  delta_inr     bigint,                          -- payable_inr minus saved_payable_inr
  bom_sheets    integer,                         -- 8x6 sheets its cut plan needs
  bom_panels    integer,
  priced_at     timestamptz not null default now(),
  src_system text not null, src_ref text, src_hash text, run_id bigint,
  unique (design_version_id, release_no)
);
comment on table engine_price is 'Each SpaceCraft design version priced by the single design engine on a catalogue release (the canvas''s own code, run headless), with its BOM size, next to what the app had saved.';

create table engine_unit_price (
  engine_price_id text not null references engine_price(id) on delete cascade,
  seq           integer not null,                -- design_unit.seq of the same version
  module_id     text,
  price_inr     bigint,
  grade         text,                            -- the grade it was priced at (a material rule may hold it above the design's)
  src_system text not null, run_id bigint,
  primary key (engine_price_id, seq)
);
comment on table engine_unit_price is 'The engine''s price for each unit of a priced design version (join design_unit on design_version_id and seq).';

-- a room's catalogue paint shade, kept apart from its paint colour, so the engine prices its painting at the paint's own rate
alter table design_room add column hl_paint text;
comment on column design_room.hl_paint is 'The catalogue paint shade on the room''s walls (SKU Creator surface code); its painting is priced at that paint''s rate.';

-- millimetres to a hundredth, not whole: SpaceCraft works in feet, and a whole-mm round trip moved a counter run's price
-- by a few rupees and, through the margin-held discount, a quote by about 0.05%. Exact enough to reprice to the rupee
drop view if exists v_white_audit; drop view if exists v_sku_use; drop view if exists v_unit;
alter table design_unit alter column x_mm type numeric(12,2), alter column y_mm type numeric(12,2),
  alter column w_mm type numeric(12,2), alter column d_mm type numeric(12,2), alter column h_mm type numeric(12,2);
alter table design_piece alter column x_mm type numeric(12,2), alter column y_mm type numeric(12,2);
alter table plan_opening alter column offset_mm type numeric(12,2), alter column width_mm type numeric(12,2),
  alter column sill_mm type numeric(12,2), alter column head_mm type numeric(12,2);
alter table plan_room alter column x_mm type numeric(12,2), alter column y_mm type numeric(12,2),
  alter column w_mm type numeric(12,2), alter column h_mm type numeric(12,2);

-- the views over units, as 008 made them
create view v_unit as
select u.id, u.design_version_id, dv.kind as version_kind, dv.version_no, d.id as design_id, d.option_code, d.library, d.home_id,
       u.seq, u.unit_kind, u.code, u.sku_id, s.name as sku_name, s.grp as sku_group, u.label, u.room_label,
       u.w_mm, u.d_mm, u.h_mm, u.x_mm, u.y_mm, u.rot_deg, u.qty, u.grade, u.finish_key, u.style_id, u.style_place,
       coalesce(sh.name, case u.finish_key when 'oak' then 'Warm oak' when 'walnut' then 'Walnut wood' when 'sage' then 'Sage matte' when 'blue' then 'Celestial blue'
         when 'graphite' then 'Graphite acrylic' when 'white' then 'White laminate' when 'acrylic' then 'Ivory acrylic' when 'asis' then 'Catalogue''s own look' end) as shade_name,
       sh.hex as shade_hex, sh.surface as shade_surface,
       (u.finish_key in ('white','acrylic') or coalesce(sh.is_white, false)) as is_white,
       u.price_inr, u.made
from design_unit u
join design_version dv on dv.id = u.design_version_id
join design d on d.id = dv.design_id
left join sku s on s.id = u.sku_id
left join style_shade sh on sh.style_id = u.style_id and sh.place = u.style_place;
comment on view v_unit is 'Every unit of every design version with its SKU, room, size, grade and the shade it actually shows (a style''s shade, or the base finish).';
comment on column v_unit.is_white is 'The unit shows white: a white or ivory base finish, or a white shade of its style.';

create view v_white_audit as
select home_id, library, design_id, version_kind, version_no, room_label, shade_name, count(*)::int as units
from v_unit
where is_white or (finish_key = 'asis' and unit_kind = 'cabinet')
group by home_id, library, design_id, version_kind, version_no, room_label, shade_name;
comment on view v_white_audit is 'Units that show white, or keep the catalogue''s own look (drawn white in 2D), by design version and room: the no-white rule (PD, 15 Oct 2026) checked across every design.';

create view v_sku_use as
select s.code, s.name, s.kind, s.grp, s.status, count(u.id)::int as units_in_latest_designs, count(distinct v.home_id)::int as homes
from sku s
left join v_unit u on u.sku_id = s.id
left join v_design_latest v on v.id = u.design_version_id
where u.id is null or v.id is not null
group by s.code, s.name, s.kind, s.grp, s.status;
comment on view v_sku_use is 'Each SKU and how often the latest version of every design uses it, across how many homes. Retired SKUs still in use show here.';


-- a design's rooms by their place in its own plan, with their size: two rooms can share a label (two balconies), and a
-- design's plan can differ from the library's version
alter table design_room drop constraint design_room_pkey;
alter table design_room add column idx integer, add column x_mm numeric(12,2), add column y_mm numeric(12,2), add column w_mm numeric(12,2), add column h_mm numeric(12,2);
create unique index design_room_idx on design_room (design_version_id, idx);
comment on column design_room.idx is 'The room''s place in the design''s own plan (two rooms can share a label).';

-- the design's own plan in full: each room's role and group (a room drawn in parts), and its doors and windows, so a
-- design record reopens on exactly its plan
alter table design_room add column role text, add column grp text;
comment on column design_room.grp is 'Rooms drawn in parts share a group (one room on the plan).';
alter table design_version add column plan_openings jsonb;
comment on column design_version.plan_openings is 'The doors and windows of the design''s own plan: [{ room_idx, side, offset_mm, width_mm, type, sill_mm, head_mm, dh_mm, flags }].';

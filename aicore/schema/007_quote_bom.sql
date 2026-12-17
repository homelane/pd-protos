-- AICore 007: quotes and BOMs. A quote prices one design version; Homebook's quote.version events carry the full
-- quote.v1 (rooms, sections, groups, items, payments), SpaceCraft's saves and locks carry the totals. A BOM is the
-- factory's list for a locked version: boards, laminate, edge band, hardware, bought-out items and every cut panel.

create table quote (
  id            text primary key,                -- 'quote:<design_version>', 'quote:homebook:<customer>:<n>'
  home_id       text not null references home(id),
  design_version_id text references design_version(id),
  version_no    integer,
  quote_code    text,                            -- quote.v1 quoteUuid: sc-<customer>-v<n>
  status        text,                            -- working, locked, emailed, used
  is_used       boolean not null default false,  -- the version the customer booked on (quote.used)
  list_inr      bigint,
  discount_inr  bigint,
  discount_pct  numeric,
  payable_inr   bigint,                          -- what the customer pays, incl GST
  gst_inr       bigint,
  modules_inr bigint, appliances_inr bigint, services_inr bigint, furniture_inr bigint, design_fee_inr bigint,
  budget_inr    bigint,
  margin_held   boolean,                         -- the discount was capped to keep the margin floor
  payments      jsonb,                           -- the payment schedule by stage
  summary       jsonb,                           -- quote.v1 summary: categories with list, payable and discount
  quoted_at     timestamptz,
  src_system text not null, src_ref text, src_hash text, run_id bigint, raw jsonb
);
create index quote_home on quote (home_id, version_no);
comment on table quote is 'A priced design version: list, discount, what the customer pays, by category. From SpaceCraft (working and locked) and Homebook (quote.version, quote.used).';

create table quote_line (
  id            text primary key,                -- '<quote>:l<seq>'
  quote_id      text not null references quote(id) on delete cascade,
  seq           integer not null,
  room          text,
  section       text,                            -- fitted, loose, appliances, services
  grp           text,
  item_ref      text,
  product_code  text,                            -- SKU code
  sku_id        text references sku(id),
  name          text,
  qty           numeric,
  unit          text,
  price_inr     bigint,
  carcass       text,
  shutter       text,
  dims          text,
  src_system text not null, run_id bigint,
  unique (quote_id, seq)
);
comment on table quote_line is 'A line of a quote.v1: one item in a group of a section of a room, with its price.';

create table bom (
  id            text primary key,                -- 'bom:homebook:<customer>:<version>'
  home_id       text not null references home(id),
  design_version_id text references design_version(id),
  version       text,
  design_version_no integer,
  locked_version integer,
  modules       integer,
  sheets        integer,                         -- 8x6 sheets (2440 x 1830) to cut
  boards        jsonb,                           -- material, thickness, shade, sheets, area, yield
  laminate      jsonb,
  edge_band     jsonb,
  hardware      jsonb,
  bought_out    jsonb,
  cut_plan      jsonb,                           -- the nesting: kerf, trim, groups, sheets, saved, advice
  issued_at     timestamptz,
  src_system text not null, src_ref text, src_hash text, run_id bigint, raw jsonb
);
create index bom_home on bom (home_id);
comment on table bom is 'The factory''s bill of materials for a locked design version, as Homebook received it (bom.version).';

create table bom_panel (
  id            text primary key,                -- '<bom>:c<seq>'
  bom_id        text not null references bom(id) on delete cascade,
  seq           integer not null,
  room          text,
  unit          text,                            -- the unit tag, e.g. KIT-03
  code          text,                            -- SKU code
  part          text,                            -- side, top, shelf, shutter…
  label         text,
  l_mm integer, w_mm integer, t_mm integer,
  qty           integer,
  board         text,
  face          text,                            -- the shade on its face
  grain         text,
  edges         jsonb,
  sheet         integer,                         -- which 8x6 sheet it is cut from
  src_system text not null, run_id bigint,
  unique (bom_id, seq)
);
comment on table bom_panel is 'One cut panel of a BOM: its unit, part, size, board, face and edges, and the sheet it is cut from.';

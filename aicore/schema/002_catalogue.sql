-- AICore 002: the catalogue as the apps design and price with it. Source: the SKU Creator release that SpaceCraft runs
-- on (its export, data/hl_catalogue.js). A design names a SKU and the release it was priced in, so a SKU is kept per
-- release (sku_release), never overwritten.

create table catalogue_release (
  id            text primary key,                -- 'release:23'
  tenant_id     text not null references tenant(id),
  no            integer not null,
  released_at   timestamptz,
  item_count    integer,
  pricing_policy jsonb,                          -- discount band, margin floor/target/ceiling, GST, tops, delivery
  src_system text not null, src_ref text, src_hash text, run_id bigint, raw jsonb,
  unique (tenant_id, no)
);
comment on table catalogue_release is 'A numbered SKU Creator release: the set of live SKUs and styles, their prices and the pricing policy at that moment.';
comment on column catalogue_release.pricing_policy is 'Discount band (min, max), margin floor, target and ceiling, GST %, rates for tops and delivery: the rules a quote is priced under.';

create table sku (
  id            text primary key,                -- 'sku:b2s-800'
  tenant_id     text not null references tenant(id),
  code          text not null,                   -- SKU Creator code, e.g. 'B2S-800'
  kind          text not null check (kind in ('unit','furniture','prop','surface','appliance')),
  name          text not null,
  room          text,                            -- where SpaceCraft lays it: Kitchen, Bedroom, Living, Bathroom...
  grp           text,                            -- SpaceCraft group: Base, Wall, Tall, Loft, Wardrobe, TV unit, Study, Puja...
  role          text,                            -- SpaceCraft role: kBase, kWall, wardrobe, livingBase...
  module_id     text,                            -- SpaceCraft's id for it, e.g. 'hl_b2s_800'
  sku_creator_id text,                           -- SKU Creator's uuid
  status        text not null default 'live' check (status in ('live','retired')),
  first_release integer, last_release integer,
  src_system text not null, src_ref text, src_hash text, run_id bigint, raw jsonb,
  unique (tenant_id, code)
);
create index sku_module on sku (module_id);
comment on table sku is 'A catalogue item by its code: cabinet units, loose furniture, props, wall surfaces and appliances.';
comment on column sku.module_id is 'The id SpaceCraft uses for this SKU in a design (design_unit.module_id), e.g. hl_b2s_800 for B2S-800.';

create table sku_release (
  id            text primary key,                -- 'skurel:23:b2s-800'
  release_id    text not null references catalogue_release(id),
  sku_id        text not null references sku(id),
  version_id    text,                            -- SKU Creator's version uuid
  name          text,
  w_mm integer, d_mm integer, h_mm integer, mount_mm integer,
  price_inr     bigint,                          -- list price (MRP) at the built size, base finish
  price_basis   text,                            -- how the price was set: quoted median, market estimate...
  sizes         jsonb,                           -- made-to-measure ranges {w,h,d:{min,max,step,built}} and cost curves
  finishes      jsonb,                           -- {base, cost{family: price}, make{family: cost}}
  cost          jsonb,                           -- {make, deliver, full, by{}}: what it costs us
  price_check   jsonb,                           -- margin at the discount band against the policy
  materials     text,
  retired       boolean not null default false,
  src_system text not null, src_ref text, src_hash text, run_id bigint, raw jsonb,
  unique (release_id, sku_id)
);
create index sku_release_sku on sku_release (sku_id);
comment on table sku_release is 'A SKU as it stood in one release: size, size ranges, list price, price by finish family, cost to make and deliver, margin check.';
comment on column sku_release.finishes is 'Finish families it can take, with the list price (cost) and make cost (make) in each family; base is the family its list price is in.';

create table style (
  id            text primary key,                -- SpaceCraft's id, e.g. 'ks_green_meadow', 'ws_w_grand_millennial_ash', 'ts_tv_attis'
  tenant_id     text not null references tenant(id),
  code          text not null,
  room          text not null check (room in ('kitchen','wardrobe','tv')),
  name          text not null,
  description   text,
  moods         jsonb not null default '[]',     -- words a brief is matched against: warm, wood, minimal, bold...
  is_white      boolean not null,                -- AICore's no-white rule (PD, 15 Oct 2026): a shade named white or whitewash, or near pure white
  is_matte      boolean not null,                -- every shade laminate or other matte surface (no gloss, acrylic or lacquered glass)
  source        jsonb,                           -- homelane.com design it is taken from {title, url, ref}
  last_release  integer,
  src_system text not null, src_ref text, src_hash text, run_id bigint, raw jsonb
);
comment on table style is 'A colour scheme for a kitchen, a wardrobe or a TV wall, from SKU Creator. Colour only: it never changes the units or their price (a marble counter aside).';
comment on column style.is_white is 'True when any shade (counter included) is named white or whitewash or is near pure white. White styles are never picked for a brief (PD, 15 Oct 2026).';

create table style_shade (
  id            text primary key,                -- 'shade:ks_green_meadow:base'
  style_id      text not null references style(id) on delete cascade,
  place         text not null,                   -- kitchen: base wall loft tall accent counter; wardrobe: shutter second insert loft accent profile; tv: base wall tall accent insert profile
  shade_code    text,
  name          text,
  hex           text,
  surface       text,                            -- laminate, high-gloss, acrylic, pu, glass, mirror, veneer, stone
  gloss         boolean,
  code_pending  boolean,                         -- the maker's code still to be confirmed in SKU Creator
  is_white      boolean,                         -- named white or whitewash, or near pure white (the no-white rule)
  src_system text not null, src_ref text, src_hash text, run_id bigint,
  unique (style_id, place)
);
comment on table style_shade is 'The shade a style puts on each place: a kitchen''s base and wall units, a wardrobe''s shutters, a TV wall''s console.';

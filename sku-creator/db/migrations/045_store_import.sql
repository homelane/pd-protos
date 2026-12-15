-- The HomeLane Store as a source (PD, 20 Oct 2026: "go to homelanestore.com and start adding modules and SKUs in bulk
-- from that into our catalogue"). store_product mirrors the store's Spacecraft collection, read from its public catalogue
-- (services/store.ts): each product or size option with its store category, brand, selling price and MRP, stated size and
-- the attributes the store shows. Nothing the store doesn't show its customers is read (no vendor or buying prices).
-- SKUs are made from it in bulk: sku_id is the SKU made from a row, skipped why none was (no size stated, a duplicate).

-- the store's types that had no category of ours
insert into category (code, name, parent_id, product_line_code, default_kind, sort_order)
select x.code, x.name, (select id from category where code = x.parent), (select product_line_code from category where code = x.parent), 'fixed', x.ord
from (values
  ('furniture.side-tables', 'Side and console tables', 'furniture', 30),
  ('furniture.storage', 'Storage furniture', 'furniture', 31),
  ('furniture.study', 'Study and office', 'furniture', 32),
  ('furniture.kids', 'Kids furniture', 'furniture', 33),
  ('furniture.balcony', 'Balcony and garden', 'furniture', 34),
  ('appliances.sinks', 'Sinks', 'appliances', 30),
  ('appliances.taps', 'Taps', 'appliances', 31),
  ('appliances.water-purifiers', 'Water purifiers', 'appliances', 32),
  ('appliances.geysers', 'Geysers', 'appliances', 33),
  ('appliances.televisions', 'Televisions', 'appliances', 34),
  ('appliances.small', 'Small appliances', 'appliances', 35)
) as x(code, name, parent, ord)
where not exists (select 1 from category c where c.code = x.code);

create table if not exists store_product (
  sku           text primary key,             -- the store's SKU (a size option's own)
  parent_sku    text,                         -- the product it is an option of
  name          text not null,
  url           text not null,
  section       text not null,                -- the store category it was read under (spacecraft/...)
  store_path    text,                         -- its own deepest store category
  category_code text,                         -- ours, by the mapping in services/store.ts
  brand         text,
  price         numeric,                      -- the selling price (Bangalore store view)
  mrp           numeric,                      -- the struck-through price
  stock         text,
  dims_text     text,                         -- the size as the store states it
  w_mm          numeric, d_mm numeric, h_mm numeric,
  dims_labelled boolean,                      -- the store labelled which is width, depth and height
  options       jsonb not null default '{}',  -- a size option's choices (Size: Queen)
  attrs         jsonb not null default '{}',  -- what the store shows (materials, colour, warranty, ...)
  image         text,
  read_at       timestamptz not null default now(),
  sku_id        uuid references sku(id) on delete set null,
  skipped       text
);
create index if not exists store_product_section_idx on store_product (section);
create index if not exists store_product_category_idx on store_product (category_code);
create index if not exists store_product_sku_idx on store_product (sku_id);

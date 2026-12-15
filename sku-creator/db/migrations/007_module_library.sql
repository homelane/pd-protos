-- The module library: the design platform's (Nucleus) module definitions,
-- imported read-only from its export. SKUs built from a module copy its
-- definition into their version, so a later import never changes a SKU.

create table if not exists nucleus_import (
  id          bigint generated always as identity primary key,
  source_dir  text not null,
  exported_on date,
  counts      jsonb not null default '{}',
  imported_at timestamptz not null default now()
);

create table if not exists nucleus_module (
  id             int primary key,           -- Nucleus CSubTID
  code           text not null,             -- ModuleName, e.g. B2DR
  name           text not null,             -- Remarks, e.g. Base Cabinet 2 Drawer
  module_class   text not null,
  shutter_class  text,
  front_combo    text not null,
  construction   text not null,
  flags          jsonb not null,
  min_w int, max_w int, min_h int, max_h int, min_d int, max_d int,
  steps          jsonb not null default '{}',
  allow_accessories boolean not null default false,
  skirt_mm       int,
  brands         text[] not null default '{}',
  applicable     text,
  enabled        boolean not null,
  modified_at    timestamptz,
  category_code  text,                      -- our category it maps to
  search         tsvector generated always as (to_tsvector('simple', code || ' ' || name || ' ' || module_class || ' ' || construction || ' ' || front_combo)) stored
);
create index if not exists nucleus_module_search_idx on nucleus_module using gin(search);
create index if not exists nucleus_module_code_idx on nucleus_module(lower(code));

create table if not exists nucleus_front (
  combo  text not null,
  seq    int  not null,
  name   text not null,
  type   text not null,
  w text not null, h text not null, x text not null, y text not null, z text not null,
  primary key (combo, seq)
);

create table if not exists nucleus_accessory (
  id    int primary key,                    -- AID
  name  text not null,
  make  text,
  data  jsonb not null
);

create table if not exists nucleus_accessory_fit (
  accessory_id int not null,
  module_id    int not null,
  data         jsonb not null,              -- cabinet and accessory min/max W, D, H; brands
  primary key (accessory_id, module_id)
);
create index if not exists nucleus_fit_module_idx on nucleus_accessory_fit(module_id);

create table if not exists nucleus_hardware (
  id        int primary key,                -- HID
  name      text not null,
  make      text,
  mfg_code  text,
  category  text,
  enabled   boolean,
  data      jsonb not null
);

create table if not exists nucleus_shutter_hardware (
  id         int primary key,               -- STSHID
  subtype    text not null,
  hardware   text not null,
  make       text,
  formula    text,
  qty        numeric,
  enabled    boolean
);

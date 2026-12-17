-- Catalogue releases: SKU Creator keeps the one live catalogue, and every push of it to SpaceCraft is a release.
-- A release records what went out (each SKU at its live version and price), what changed since the last one
-- (added, changed, removed), and every SKU that was released once and isn't live any more (retired: discontinued,
-- or off the canvas), with the version it last went out at, so a home designed with it can still show it and
-- its designer can be told to replace it. The server pushes a new release whenever the live catalogue changes
-- (checked on a timer) or when someone asks for one.

create table if not exists catalogue_release (
  id          serial primary key,
  created_at  timestamptz not null default now(),
  created_by  text not null,
  trigger     text not null,                -- 'schedule' | 'manual' | 'script'
  fingerprint text not null,                -- the live catalogue it was made from (see services/catalogue.ts)
  entries     jsonb not null,               -- [{code, sku_id, version_id, version_no, price, name, canvas_id, kind}]
  changes     jsonb not null,               -- {added: [...], changed: [{code, from, to, price_from, price_to}], removed: [...]}
  retired     jsonb not null default '[]'   -- every SKU released once and not live now, with its last released version
);
create index if not exists catalogue_release_created_idx on catalogue_release (created_at desc);

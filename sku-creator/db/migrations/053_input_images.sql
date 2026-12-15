-- The image library (PD, 7 Nov 2026: "Imagine that we have a DB of those, and we are essentially putting out the material
-- deck from there"): a real image of each input a unit is made with, for the material deck a customer agrees to. A shade,
-- a handle, a hinge or drawer system by make and model, a board, an edge band, a profile, glass, an accessory: one image
-- each, kept once by content in asset, with where it came from (HomeLane's own catalogue documents, the maker's site, the
-- laminate maker's shade page, HomeLane's store) and who added it. A shade's Core Finish Sheet image stays its texture
-- (shade.texture_asset_id); this is the picture of anything else, and of a shade HomeLane has no image of.
create table if not exists input_image (
  ref         text primary key
              check (ref ~ '^(shade|finish|board|edge|hardware|handle|profile|glass|model|accessory):[A-Za-z0-9._-]+$'),
  asset_id    uuid not null references asset(id),
  source      text not null check (source in ('homelane', 'maker', 'vendor', 'store')),
  source_ref  text not null,          -- the document (and page) in HomeLane's folder, or the image's address on the maker's site
  page        text,                   -- the maker's page for it
  title       text not null,          -- what the source calls it
  match       text not null check (match in ('exact', 'same-range', 'representative', 'name-only')),
  make        text,
  code        text,
  kind        text,                   -- for an accessory or a model: hinge, runner, drawer, lift-up, basket, ...
  added_by    text not null,
  added_at    timestamptz not null default now()
);
create index if not exists input_image_asset on input_image (asset_id);

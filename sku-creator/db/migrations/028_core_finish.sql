-- The Core Finish Sheet digitised (17 Oct 2026, asked for by PD: "a core finish board ... so that we can use that to
-- construct other elements"). A shade from the sheet carries its HomeLane code, the vendor's shade number, its
-- surface, where it is used and sold, and the sheet's other columns (sheet: the tab and row it is on, its ranges,
-- edge-band code and match, designs it applies to, remarks). Its swatch is HomeLane's own finish image
-- (texture_asset_id, with preview_hex its average colour), or the colour its RAL code stands for; colour_source says
-- which and colour_ref names the image or code. A shade with neither has no preview_hex: it needs a swatch.
-- source stays null on these: source marks a shade that is not on the sheet (a colour read off homelane.com designs,
-- code pending). npm run add:core-finishes -w server reads the sheet and the images and imports them.

alter table shade add column if not exists hl_code       text;
alter table shade add column if not exists erp_code      text;
alter table shade add column if not exists shade_no      text;
alter table shade add column if not exists vendor        text;
alter table shade add column if not exists family        text;
alter table shade add column if not exists surface       text;
alter table shade add column if not exists use_on        text[] not null default '{}';
alter table shade add column if not exists availability  text check (availability in ('all_cities', 'select_cities', 'ending'));
alter table shade add column if not exists colour_source text check (colour_source in ('image', 'ral', 'ral-design'));
alter table shade add column if not exists colour_ref    text;
alter table shade add column if not exists sheet         jsonb;
alter table shade add column if not exists imported_at   timestamptz;
alter table shade add column if not exists imported_by   text;
create unique index if not exists shade_hl_code_key on shade (hl_code) where hl_code is not null;

-- 015: what a SpaceCraft design carries since 17 Oct 2026 (every catalogue item usable: js/hl_complete.js, js/rules_complete.js)
-- so a design rebuilt from its record prices as the canvas does: a unit's own fitting height (a curtain at its window) and
-- a wardrobe's internals (its bays, priced inside its price); a room's lacquered glass panelling (priced by its area) and
-- the false ceiling SKU it is priced at.
alter table design_unit add column if not exists mount_mm numeric(12,2), add column if not exists internals jsonb;
comment on column design_unit.mount_mm is 'Its own fitting height above the floor, where it has one (a curtain from its rod, a blind at its sill), mm.';
comment on column design_unit.internals is 'A wardrobe''s internals, bay by bay: [{ role: hanging | longHang | shelves | drawers, w: bay width mm }]. Priced inside the wardrobe''s price.';
alter table design_room add column if not exists glass_panel jsonb, add column if not exists ceiling_sku text;
comment on column design_room.glass_panel is 'Lacquered glass panelling in the room: { sqft, side }; priced as a service by its area at the catalogue rate.';
comment on column design_room.ceiling_sku is 'The false ceiling SKU the room is priced at (SpaceCraft canvas id), when not the catalogue''s first.';

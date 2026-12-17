-- Foyer presets (PD, 2 Nov 2026: "create some Foyer presets ... a set of fixed boxes in width. The height is a variable,
-- and we fit the number of boxes based on the space available"). Each is a style made of foyer boxes, with the fit
-- (geometry.preset.fit) that lays it on a wall of any width it is for.
insert into category (code, name, parent_id, product_line_code, default_kind, sort_order)
select 'presets.foyer', 'Foyer presets', (select id from category where code = 'presets'), 'spacecraft-pro', 'parametric', 5
where not exists (select 1 from category where code = 'presets.foyer');

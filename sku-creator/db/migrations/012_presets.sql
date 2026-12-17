-- Presets: live SKUs put together as one unit (a TV unit with its wall panel, a wardrobe with a study table
-- or a dresser, a tall unit with its built-in oven). They are made-to-measure (Nucleus) SKUs on the
-- preset.assembly@1 generator, filed by the room they are for.

insert into category (code, name, parent_id, product_line_code, default_kind, sort_order)
select 'presets', 'Presets', (select id from category where code = 'modular'), 'spacecraft-pro', 'parametric', 90
where not exists (select 1 from category where code = 'presets');

insert into category (code, name, parent_id, product_line_code, default_kind, sort_order)
select x.code, x.name, (select id from category where code = 'presets'), 'spacecraft-pro', 'parametric', x.ord
from (values ('presets.living', 'Living room presets', 1), ('presets.bedroom', 'Bedroom presets', 2),
             ('presets.kitchen', 'Kitchen presets', 3), ('presets.bathroom', 'Bathroom presets', 4)) as x(code, name, ord)
where not exists (select 1 from category c where c.code = x.code);

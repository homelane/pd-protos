-- Wardrobe internals: two-tone pre-laminate boards in two standard shades,
-- a category for them, and the bay fit between wardrobes and internals.
-- Guards keep this a no-op on a fresh database, where the seed adds them.

insert into shade (code, finish_code, name, preview_hex)
select 'prelam-walnut', 'prelam', 'Walnut', '#7a5238'
where exists (select 1 from finish where code = 'prelam')
on conflict (code) do nothing;

insert into category (code, name, parent_id, product_line_code, default_kind)
select 'bedroom-wardrobe.wardrobe-internals', 'Wardrobe Internals', c.id, 'spacecraft-pro', 'hosted'
from category c where c.code = 'bedroom-wardrobe'
on conflict (code) do nothing;

insert into interface_type (code, name, description, spec_keys)
select 'bay.wardrobe', 'Wardrobe bay', 'The inside of one wardrobe bay, which internals fit into', '{w_mm,h_mm,d_mm}'
where exists (select 1 from product_line)
on conflict (code) do nothing;

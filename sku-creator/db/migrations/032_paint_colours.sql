-- Paint colours (17 Oct 2026, asked for by PD: "10 to 12 paint options that we can apply in SpaceCraft"): three more
-- interior paint colours beside the ones from the start, so the catalogue can offer one paint SKU per colour
-- (catalogues/paints-2026-10.json). Like every paint shade, the colour is representative: no paint maker's shade card
-- is in yet, so shade.source says so until the shade codes are matched.

insert into shade (code, finish_code, name, preview_hex) values
  ('paint-warm-taupe',    'paint', 'Warm Taupe',    '#b8a898'),
  ('paint-deep-teal',     'paint', 'Deep Teal',     '#2f6b6e'),
  ('paint-mustard-ochre', 'paint', 'Mustard Ochre', '#c9a04a')
on conflict (code) do nothing;

update shade set source = 'representative colour (paint maker''s shade code pending)'
 where finish_code = 'paint' and source is null;

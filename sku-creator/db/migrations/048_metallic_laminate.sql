-- Stainless and metallic laminates (PD, 21 Oct 2026: "I would also want to have an option where I can apply one or more
-- colour laminates to the entire kitchen or specific units in the kitchen. Stainless laminates also, PU acrylic, all of
-- those"). The Core Finish Sheet has none, so they are a finish of their own at the market's metallic laminate rate
-- (1 mm, 8 x 4 ft, IndiaMART), two brushed shades as the trade sells them. No supplier image or code yet: they carry no
-- colour (the Finishes board asks for a swatch rather than guessing one), and the canvas draws them as brushed metal.
insert into finish (code, name) values ('metallic', 'Metallic laminate') on conflict (code) do nothing;
insert into shade (code, finish_code, name, status, source, source_url, family, surface, use_on, availability)
values
  ('met-brushed-stainless', 'metallic', 'Brushed stainless steel', 'current', 'Market: metallic laminate, 1 mm, 8 x 4 ft (IndiaMART)', 'https://m.indiamart.com/impcat/metal-laminates.html', 'Metallic', 'Brushed', '{shutter}', null),
  ('met-brushed-black-stainless', 'metallic', 'Brushed black stainless steel', 'current', 'Market: metallic laminate, 1 mm, 8 x 4 ft (IndiaMART)', 'https://m.indiamart.com/impcat/metal-laminates.html', 'Metallic', 'Brushed', '{shutter}', null)
on conflict (code) do nothing;

-- Swatches for every material (PD, 7 Nov 2026: "proper rectangular swatch-like images of all the materials, even if it's a
-- placeholder ... even just the certain shape and form, helps"). Two more kinds of picture in the image library:
--   drawn   a swatch drawn here in the material's own form (wood grain, granite's flecks, a gloss's sheen, a weave ...) and
--           its colour, where no real picture is found; always match 'placeholder', and a real picture replaces it the
--           moment one is added (routes/images.ts never lets a drawn one over a real one)
--   person  a picture a person gave for it (who and when in source_ref), as PD gave the black granite's
alter table input_image drop constraint if exists input_image_source_check;
alter table input_image add constraint input_image_source_check
  check (source in ('homelane', 'maker', 'vendor', 'store', 'person', 'drawn'));
alter table input_image drop constraint if exists input_image_match_check;
alter table input_image add constraint input_image_match_check
  check (match in ('exact', 'same-range', 'representative', 'name-only', 'placeholder'));
alter table input_image drop constraint if exists input_image_drawn_placeholder;
alter table input_image add constraint input_image_drawn_placeholder check ((source = 'drawn') = (match = 'placeholder'));

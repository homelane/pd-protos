-- Handles as parts (PD, 26 Oct 2026: "Handles are a very extensive part of our work, and we should have a part list";
-- "go ahead with Hettich"): each maker's model, from catalogues/handles-*.json, is a part of its own (handle:<make>-<order
-- number>) that can be closed to new designs or discontinued like any other, one at a time or many in one go.
alter table catalogue_switch drop constraint if exists catalogue_switch_ref_check;
alter table catalogue_switch add constraint catalogue_switch_ref_check
  check (ref ~ '^(sku|board|finish|shade|edge|hardware|handle|profile|glass|brand):[A-Za-z0-9._-]+$');

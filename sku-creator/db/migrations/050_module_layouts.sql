-- A module's front layouts (PD, 28 Oct 2026: "fix the module import dropping rows"). The Nucleus export lists a module
-- once per front layout (W1S as KIT-1S, KIT-1S-ALU and KIT-1S-Wooden: the same module in a plain, an aluminium-frame and
-- a wooden-frame front), and the library is keyed on the module, so the import kept the first row and dropped the rest:
-- 2,465 of 7,129 rows, on 643 modules. Each module now keeps every layout the export lists; front_combo stays its first.
alter table nucleus_module add column if not exists front_combos text[] not null default '{}';
update nucleus_module set front_combos = array[front_combo] where front_combos = '{}';
-- and is found by any of them, not only its first: the search words take the layouts as one line the import writes
alter table nucleus_module add column if not exists layouts text not null default '';
update nucleus_module set layouts = array_to_string(front_combos, ' ');
alter table nucleus_module drop column if exists search;
alter table nucleus_module add column search tsvector generated always as
  (to_tsvector('simple', code || ' ' || name || ' ' || module_class || ' ' || construction || ' ' || layouts)) stored;
create index if not exists nucleus_module_search_idx on nucleus_module using gin(search);

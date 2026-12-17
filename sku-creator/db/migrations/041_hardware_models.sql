-- Hardware by make and model (PD's list, 20 Oct 2026): a SKU's fittings record their model and the maker's part number
-- beside the make, picked from the module library's accessories and hardware list (core hardware.ts, rules/hardware.ts).
alter table sku_hardware add column if not exists model text;
alter table sku_hardware add column if not exists part_no text;

-- the makes the module library's accessories and fittings name that the brands didn't list
insert into hardware (code, name) values
  ('spitze', 'Spitze'), ('everyday', 'Everyday'), ('kessebohmer', 'Kessebohmer'), ('rehau', 'Rehau')
on conflict do nothing;

-- a new version starts with its model and part number too
create or replace function start_new_version(p_sku_id uuid, p_actor text)
returns uuid language plpgsql as $$
declare
  src    sku_version%rowtype;
  new_id uuid;
begin
  if exists (select 1 from sku_version where sku_id = p_sku_id and state in ('draft', 'in_review')) then
    raise exception 'this SKU already has an open version';
  end if;
  select * into src from sku_version where sku_id = p_sku_id and state = 'published';
  if not found then
    raise exception 'no published version to start from';
  end if;

  insert into sku_version (sku_id, version_no, label, generator_key, mount, width_mm, depth_mm,
                           height_mm, placement, geometry, pricing_model, pricing, notes, created_by)
  select sku_id, (select max(version_no) + 1 from sku_version where sku_id = p_sku_id), label,
         generator_key, mount, width_mm, depth_mm, height_mm, placement, geometry,
         pricing_model, pricing, notes, p_actor
    from sku_version where id = src.id
  returning id into new_id;

  insert into sku_parameter (version_id, key, label, type, scope, unit, min_value, max_value, step, options, default_value, sort_order)
    select new_id, key, label, type, scope, unit, min_value, max_value, step, options, default_value, sort_order
      from sku_parameter where version_id = src.id;
  insert into sku_material_slot (version_id, slot_key, label, substrate_code, default_shade_code, sort_order)
    select new_id, slot_key, label, substrate_code, default_shade_code, sort_order
      from sku_material_slot where version_id = src.id;
  insert into sku_slot_option (version_id, slot_key, finish_code, shade_code)
    select new_id, slot_key, finish_code, shade_code from sku_slot_option where version_id = src.id;
  insert into sku_hardware (version_id, hardware_code, component, qty_rule, model, part_no)
    select new_id, hardware_code, component, qty_rule, model, part_no from sku_hardware where version_id = src.id;
  insert into sku_interface (version_id, interface_code, role, spec)
    select new_id, interface_code, role, spec from sku_interface where version_id = src.id;
  insert into sku_version_asset (version_id, role, asset_id, meta)
    select new_id, role, asset_id, meta from sku_version_asset where version_id = src.id;
  insert into field_evidence (version_id, field_path, value, reference_id, locator, quote, method,
                              confidence, agent_run_id, confirmed_by, confirmed_at)
    select new_id, field_path, value, reference_id, locator, quote, method,
           confidence, agent_run_id, confirmed_by, confirmed_at
      from field_evidence where version_id = src.id;

  insert into review_event (sku_id, version_id, action, actor, comment)
    values (p_sku_id, new_id, 'new_version', p_actor, format('started from v%s', src.version_no));
  return new_id;
end $$;

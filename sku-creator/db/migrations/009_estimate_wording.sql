-- A price estimated from market rates says so in the checklist, instead of "pattern match".
create or replace function validate_sku_version(p_version_id uuid)
returns table (level text, code text, field text, message text)
language plpgsql stable as $$
declare
  v   sku_version%rowtype;
  s   sku%rowtype;
  dim text;
  val numeric;
  p   record;
  i   record;
  k   text;
begin
  select * into v from sku_version where id = p_version_id;
  if not found then
    return query select 'error', 'E_NOT_FOUND', null::text, 'Version not found';
    return;
  end if;
  select * into s from sku where id = v.sku_id;

  if s.status in ('discontinued', 'archived') then
    return query select 'error', 'E_SKU_STATUS', 'status',
      format('SKU is %s; reinstate it before publishing a new version', s.status);
  end if;

  if not exists (select 1 from reference_doc r where r.sku_id = s.id) then
    return query select 'error', 'E_NO_REFERENCE', 'references',
      'Attach at least one reference (drawing, spec sheet, photo or URL)';
  end if;

  -- geometry
  if s.kind in ('parametric', 'hosted') and v.generator_key is null then
    return query select 'error', 'E_GENERATOR', 'generator_key',
      format('A %s SKU needs a geometry generator', s.kind);
  end if;
  if s.kind = 'fixed' and v.generator_key is null
     and not exists (select 1 from sku_version_asset a where a.version_id = v.id and a.role = 'model') then
    return query select 'error', 'E_GEOMETRY', 'geometry',
      'A fixed SKU needs a 3D model or a proxy generator';
  end if;
  if s.kind = 'fixed'
     and not exists (select 1 from sku_version_asset a where a.version_id = v.id and a.role = 'model') then
    return query select 'warning', 'W_PROXY_ONLY', 'geometry',
      'No 3D model uploaded; the room builder will show the proxy shape';
  end if;
  if (v.geometry #>> '{model,max_mismatch_pct}')::numeric > 5 then
    return query select 'warning', 'W_MODEL_SCALE', 'geometry',
      format('Uploaded model differs from the stated dimensions by %s%%', v.geometry #>> '{model,max_mismatch_pct}');
  end if;

  -- dimensions: required for fixed and parametric, each one evidenced
  foreach dim in array array['width_mm', 'depth_mm', 'height_mm'] loop
    val := case dim when 'width_mm' then v.width_mm when 'depth_mm' then v.depth_mm else v.height_mm end;
    if val is null and s.kind in ('fixed', 'parametric') then
      return query select 'error', 'E_DIM_MISSING', dim, format('%s is not stated', replace(dim, '_mm', ''));
    elsif val is not null and not exists (
      select 1 from field_evidence e where e.version_id = v.id and e.field_path = dim) then
      return query select 'error', 'E_NO_EVIDENCE', dim,
        format('%s has no source; link it to a reference or mark it as entered manually', replace(dim, '_mm', ''));
    end if;
  end loop;

  -- AI or regex values must be confirmed by a person
  return query
    select 'error', 'E_UNCONFIRMED', e.field_path,
           format('Confirm %s against its source (%s)',
                  replace(replace(regexp_replace(e.field_path, '^(spec|param|interface)\.', ''), '_mm', ''), '_', ' '),
                  case when e.method = 'heuristic' and e.field_path = 'pricing' then 'estimated from market rates' when e.method = 'heuristic' then 'found by pattern match' else 'found by AI extraction' end)
    from field_evidence e
    where e.version_id = v.id and e.method in ('ai_extracted', 'heuristic') and e.confirmed_at is null;
  return query
    select 'error', 'E_EVIDENCE_SOURCE', e.field_path,
           format('The source for %s has been removed; cite another or enter it by hand', e.field_path)
    from field_evidence e
    where e.version_id = v.id and e.method in ('ai_extracted', 'heuristic') and e.reference_id is null;

  -- parameters: defaults must sit inside their own ranges
  for p in select * from sku_parameter where version_id = v.id loop
    if p.type = 'number' then
      if jsonb_typeof(p.default_value) <> 'number' then
        return query select 'error', 'E_PARAM_DEFAULT', 'param.' || p.key, format('%s default is not a number', p.label);
      elsif (p.min_value is not null and (p.default_value #>> '{}')::numeric < p.min_value)
         or (p.max_value is not null and (p.default_value #>> '{}')::numeric > p.max_value) then
        return query select 'error', 'E_PARAM_RANGE', 'param.' || p.key,
          format('%s default %s is outside %s to %s', p.label, p.default_value, p.min_value, p.max_value);
      end if;
    elsif p.type = 'enum' and not exists (
      select 1 from jsonb_array_elements(p.options) o where o -> 'value' = p.default_value) then
      return query select 'error', 'E_PARAM_OPTION', 'param.' || p.key,
        format('%s default is not one of its options', p.label);
    end if;
  end loop;

  -- finishes
  if s.kind = 'surface' and not exists (select 1 from sku_slot_option o where o.version_id = v.id) then
    return query select 'error', 'E_SURFACE_FINISH', 'slots', 'A surface SKU needs at least one finish option';
  end if;
  return query
    select 'error', 'E_SLOT_EMPTY', 'slot.' || m.slot_key, format('Slot "%s" has no finish options', m.label)
    from sku_material_slot m
    where m.version_id = v.id
      and not exists (select 1 from sku_slot_option o where o.version_id = m.version_id and o.slot_key = m.slot_key);
  return query
    select 'error', 'E_SLOT_DEFAULT', 'slot.' || m.slot_key,
           format('Default shade for "%s" is not one of its options', m.label)
    from sku_material_slot m
    join shade sh on sh.code = m.default_shade_code
    where m.version_id = v.id
      and not exists (
        select 1 from sku_slot_option o
        where o.version_id = m.version_id and o.slot_key = m.slot_key
          and o.finish_code = sh.finish_code and (o.shade_code is null or o.shade_code = sh.code));

  -- interfaces: every compared dimension must be stated
  for i in select si.*, it.spec_keys, it.name from sku_interface si
           join interface_type it on it.code = si.interface_code where si.version_id = v.id loop
    foreach k in array i.spec_keys loop
      if jsonb_typeof(i.spec -> k) is distinct from 'number' then
        return query select 'error', 'E_INTERFACE_SPEC', 'interface.' || i.interface_code,
          format('%s (%s) has no %s stated', i.name, case i.role when 'requires' then 'needed' else 'provided' end,
                 case k when 'w_mm' then 'width' when 'h_mm' then 'height' when 'd_mm' then 'depth' else k end);
      end if;
    end loop;
  end loop;

  -- pricing
  if v.pricing_model is null then
    return query select 'error', 'E_PRICING', 'pricing', 'No pricing model';
  elsif (v.pricing_model = 'fixed'      and coalesce((v.pricing ->> 'mrp')::numeric, 0) <= 0)
     or (v.pricing_model = 'per_length' and coalesce((v.pricing ->> 'rate_per_rft')::numeric, 0) <= 0)
     or (v.pricing_model = 'per_area'   and coalesce((v.pricing ->> 'rate_per_sqft')::numeric, 0) <= 0)
     or (v.pricing_model = 'composite'  and coalesce(jsonb_array_length(v.pricing -> 'terms'), 0) = 0) then
    return query select 'error', 'E_PRICING', 'pricing', format('%s pricing is missing its rate', v.pricing_model);
  end if;

  if not exists (select 1 from sku_version_asset a where a.version_id = v.id and a.role = 'thumbnail') then
    return query select 'warning', 'W_NO_THUMBNAIL', 'thumbnail', 'No thumbnail captured yet';
  end if;
end $$;

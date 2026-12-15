-- A unit with sizes estimated from a photo goes live by a more manual process (PD, 12 Oct 2026): the chat may send it
-- for Category check, where each estimated size has to be confirmed by the checker (or the version sent back with the
-- right size) before it can be approved. validate_sku_version: W_ESTIMATED while it is made, E_ESTIMATED at Category
-- check. confirm_estimates: the checker confirms them, recorded under the checker's name.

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
  if s.kind = 'site' and v.generator_key is null
     and not exists (select 1 from sku_version_asset a where a.version_id = v.id and a.role = 'model') then
    return query select 'error', 'E_GEOMETRY', 'geometry',
      'Site work needs a generator (a false ceiling, or a concept from its photo) or a 3D model';
  end if;
  if v.generator_key = 'concept.composed@1' and coalesce(jsonb_array_length(v.geometry #> '{composed,parts}'), 0) = 0 then
    return query select 'error', 'E_CONCEPT_PARTS', 'geometry',
      'The concept has no parts laid out yet, so it has no shape';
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

  -- dimensions: required for fixed and parametric SKUs and for concepts, each one evidenced
  foreach dim in array array['width_mm', 'depth_mm', 'height_mm'] loop
    val := case dim when 'width_mm' then v.width_mm when 'depth_mm' then v.depth_mm else v.height_mm end;
    if val is null and (s.kind in ('fixed', 'parametric') or v.generator_key = 'concept.composed@1') then
      return query select 'error', 'E_DIM_MISSING', dim, format('%s is not stated', replace(dim, '_mm', ''));
    elsif val is not null and not exists (
      select 1 from field_evidence e where e.version_id = v.id and e.field_path = dim) then
      return query select 'error', 'E_NO_EVIDENCE', dim,
        format('%s has no source; link it to a reference or mark it as entered manually', replace(dim, '_mm', ''));
    end if;
  end loop;

  -- a value the system read but could not check against its source's text (from a photo or a drawing, a pattern
  -- match, an estimate from market rates) is a note for the Category checker, who approves the version with it in
  -- view; it no longer stops the maker sending it (PD, 11 Oct 2026). A value cited to a page or a PDF's text is
  -- checked against it when it is read, and confirmed by the source check.
  return query
    select 'warning', 'W_UNCHECKED', e.field_path,
           format('Not checked against a source: %s %s (%s)',
                  replace(replace(regexp_replace(e.field_path, '^(spec|param|interface|slot)\.', ''), '_mm', ''), '_', ' '),
                  left(e.value::text, 40),
                  case when e.method = 'heuristic' and e.field_path = 'pricing' then 'an estimate from market rates' when e.method = 'heuristic' then 'found by pattern match' else 'read by AI from a photo or drawing' end)
    from field_evidence e
    where e.version_id = v.id and e.method in ('ai_extracted', 'heuristic') and e.confirmed_at is null;
  -- a size estimated from a photo (PD, 12 Oct 2026: photos give approximate sizes, and those units go live by a more
  -- manual, educated process): a note while it is made, so the chat can send it; waiting for Category check, it stops
  -- the approval until the checker confirms it (confirm_estimates) or sends the version back to be corrected
  return query
    select case when v.state = 'in_review' then 'error' else 'warning' end,
           case when v.state = 'in_review' then 'E_ESTIMATED' else 'W_ESTIMATED' end, e.field_path,
           format('%s %s is estimated from a photo%s: %s',
                  initcap(replace(replace(regexp_replace(e.field_path, '^(spec|param)\.', ''), '_mm', ''), '_', ' ')),
                  trim(both '"' from e.value::text),
                  coalesce(' (' || nullif(trim(e.quote), '') || ')', ''),
                  case when v.state = 'in_review' then 'confirm it with Confirm sizes, or send it back with the right size, before approving'
                       else 'the Category checker confirms it before it goes live' end)
    from field_evidence e
    where e.version_id = v.id and e.method = 'estimated' and e.confirmed_at is null;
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

create or replace function confirm_estimates(p_version_id uuid, p_actor text, p_fields text[] default null)
returns int language plpgsql as $$
declare
  v sku_version%rowtype;
  n int;
begin
  select * into v from sku_version where id = p_version_id for update;
  if v.state <> 'in_review' then
    raise exception 'estimated sizes are confirmed at Category check (this version is %)', v.state;
  end if;
  perform assert_checker(p_version_id, p_actor, 'confirm the estimated sizes of');
  update field_evidence set confirmed_by = trim(p_actor), confirmed_at = now()
   where version_id = p_version_id and method = 'estimated' and confirmed_at is null
     and (p_fields is null or field_path = any(p_fields));
  get diagnostics n = row_count;
  return n;
end $$;

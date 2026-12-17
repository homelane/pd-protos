-- The Category checker confirms sizes estimated from a photo on a version waiting for Category check, whose children
-- are otherwise frozen. The one change let through: an estimated size gaining its confirmation (who, when), while
-- confirm_estimates runs; its value, field and source stay as they are.

create or replace function guard_version_child() returns trigger language plpgsql as $$
declare
  v_id    uuid := case when tg_op = 'DELETE' then old.version_id else new.version_id end;
  v_state version_state;
begin
  select state into v_state from sku_version where id = v_id;
  if tg_table_name = 'field_evidence' and tg_op = 'UPDATE' and v_state = 'in_review'
     and coalesce(current_setting('sku.confirming_estimates', true), '') = 'on' then
    if old.method = 'estimated' and new.method = old.method and new.field_path = old.field_path and new.value = old.value
       and new.reference_id is not distinct from old.reference_id then
      return new;
    end if;
  end if;
  -- v_state is null when the parent version itself is being deleted (cascade).
  if v_state is not null and v_state <> 'draft' then
    raise exception '% of a % version cannot be changed', tg_table_name, v_state;
  end if;
  return case when tg_op = 'DELETE' then old else new end;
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
  perform assert_checker(p_version_id, p_actor, 'check');                                -- "can check", "has to check it"
  perform set_config('sku.confirming_estimates', 'on', true);
  update field_evidence set confirmed_by = trim(p_actor), confirmed_at = now()
   where version_id = p_version_id and method = 'estimated' and confirmed_at is null
     and (p_fields is null or field_path = any(p_fields));
  get diagnostics n = row_count;
  perform set_config('sku.confirming_estimates', 'off', true);
  return n;
end $$;

-- A SKU re-coded to its family code (036) keeps its switches: a switch is keyed by the SKU's code (sku:<code>), so
-- recode_sku moves its switches to the new code with it, and the old code stays an alias for everything else.
create or replace function recode_sku(p_sku uuid, p_code text, p_name text, p_actor text, p_reason text)
returns void language plpgsql as $$
declare
  old_code text;
  old_name text;
begin
  select code, name into old_code, old_name from sku where id = p_sku for update;
  if old_code is null then raise exception 'no such SKU'; end if;
  if p_code = old_code and coalesce(p_name, old_name) = old_name then return; end if;
  if exists (select 1 from sku where code = p_code and id <> p_sku) then raise exception 'code % is another SKU''s', p_code; end if;
  if exists (select 1 from sku_alias where code = p_code and sku_id <> p_sku) then raise exception 'code % is an old code of another SKU', p_code; end if;
  if p_code <> old_code then
    insert into sku_alias (code, sku_id, reason, created_by) values (old_code, p_sku, p_reason, p_actor) on conflict (code) do nothing;
    delete from sku_alias where code = p_code and sku_id = p_sku;
    update catalogue_switch set ref = 'sku:' || p_code where ref = 'sku:' || old_code;
  end if;
  perform set_config('sku.recode', 'on', true);
  update sku set code = p_code, name = coalesce(nullif(trim(p_name), ''), name), family_code = p_code where id = p_sku;
  perform set_config('sku.recode', 'off', true);
  insert into review_event (sku_id, action, actor, comment)
    values (p_sku, 'recoded', p_actor, format('%s -> %s%s', old_code, p_code, coalesce(': ' || p_reason, '')));
end $$;

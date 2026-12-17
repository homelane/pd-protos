-- One code per family (PD, 19 Oct 2026: "Let's drop the width from the code so that one code covers the entire range of
-- the family. We will need the range, and we will need the steps in which the changes can be made, both"). A
-- made-to-measure SKU's code names its family (its library module, -OT with its own top, -T on tall units), never a
-- width; its parameters' ranges and steps say the sizes it is made at. A SKU re-coded keeps every old code as an alias
-- (sku_alias), so saved homes, quotes, Homebook and the chats still find it by the code they knew.

alter type review_action add value if not exists 'recoded';

create table if not exists sku_alias (
  code        text primary key check (code ~ '^[A-Z0-9][A-Z0-9-]{2,39}$'),
  sku_id      uuid not null references sku(id) on delete cascade,
  reason      text,
  created_by  text not null,
  created_at  timestamptz not null default now()
);
create index if not exists sku_alias_sku_idx on sku_alias(sku_id);

-- the code is still fixed, except through recode_sku (which keeps the old one as an alias)
create or replace function guard_sku() returns trigger language plpgsql as $$
begin
  if new.kind <> old.kind then
    raise exception 'SKU % kind is fixed at creation (was %, got %)', old.code, old.kind, new.kind;
  end if;
  if new.code <> old.code and coalesce(current_setting('sku.recode', true), '') <> 'on' then
    raise exception 'SKU code % cannot be changed (recode_sku re-codes it and keeps the old code as an alias)', old.code;
  end if;
  return new;
end $$;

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
  end if;
  perform set_config('sku.recode', 'on', true);
  update sku set code = p_code, name = coalesce(nullif(trim(p_name), ''), name), family_code = p_code where id = p_sku;
  perform set_config('sku.recode', 'off', true);
  insert into review_event (sku_id, action, actor, comment)
    values (p_sku, 'recoded', p_actor, format('%s -> %s%s', old_code, p_code, coalesce(': ' || p_reason, '')));
end $$;

-- a SKU by its code or any old one
create or replace function sku_by_code(p_code text) returns uuid language sql stable as $$
  select coalesce((select id from sku where code = upper(trim(p_code))), (select sku_id from sku_alias where code = upper(trim(p_code))));
$$;

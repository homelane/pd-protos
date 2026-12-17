-- Maker-checker. Anyone can make a SKU version (create, edit, send it for checking). Two checkers stand
-- between a draft and the live catalogue: the system (the validation checklist, run when the maker sends
-- it and again on approval) and a person from the Category team, who approves it or sends it back.
-- The person approving must not have worked on that version.

create table if not exists category_checker (
  name       text primary key,
  added_by   text not null,
  created_at timestamptz not null default now()
);
create unique index if not exists category_checker_lower_idx on category_checker (lower(name));

-- who worked on a version besides its creator (each save adds the actor)
alter table sku_version add column if not exists edited_by text[] not null default '{}';

-- seed data (sample SKUs) is published without a Category checker; nothing else sets this
create or replace function seeding() returns boolean language sql stable as $$
  select coalesce(current_setting('sku.seeding', true), '') = 'on'
$$;

create or replace function is_category_checker(p_actor text) returns boolean language sql stable as $$
  select exists (select 1 from category_checker where lower(name) = lower(trim(p_actor)))
$$;

-- the makers of a version: who created it, who saved it, who sent it for checking
create or replace function version_makers(p_version_id uuid) returns text[] language sql stable as $$
  select array(
    select distinct lower(trim(x)) from (
      select created_by as x from sku_version where id = p_version_id
      union all select unnest(edited_by) from sku_version where id = p_version_id
      union all select actor from review_event where version_id = p_version_id and action = 'submitted'
    ) m where x is not null
  )
$$;

create or replace function assert_checker(p_version_id uuid, p_actor text, p_what text)
returns void language plpgsql as $$
begin
  if seeding() then return; end if;
  if not is_category_checker(p_actor) then
    raise exception 'Only someone from the Category team can % (maker-checker). "%" is not on the Category team.', p_what, coalesce(nullif(trim(p_actor), ''), 'creator');
  end if;
  if p_version_id is not null and lower(trim(p_actor)) = any(version_makers(p_version_id)) then
    raise exception 'You worked on this version, so another Category checker has to % it (maker-checker).', p_what;
  end if;
end $$;

create or replace function reject_sku_version(p_version_id uuid, p_actor text, p_comment text)
returns void language plpgsql as $$
declare
  v sku_version%rowtype;
begin
  select * into v from sku_version where id = p_version_id for update;
  if v.state <> 'in_review' then
    raise exception 'only a version waiting for Category check can be sent back (this version is %)', v.state;
  end if;
  perform assert_checker(p_version_id, p_actor, 'send back');
  if coalesce(trim(p_comment), '') = '' then
    raise exception 'say what needs to change when sending a version back';
  end if;
  update sku_version set state = 'draft', submitted_at = null where id = p_version_id;
  insert into review_event (sku_id, version_id, action, actor, comment)
    values (v.sku_id, v.id, 'rejected', p_actor, p_comment);
end $$;

-- Approving publishes: the previous live version is superseded and this one becomes current.
create or replace function publish_sku_version(p_version_id uuid, p_actor text, p_comment text default null)
returns void language plpgsql as $$
declare
  v        sku_version%rowtype;
  prev_id  uuid;
  problems text;
begin
  select * into v from sku_version where id = p_version_id for update;
  if v.state <> 'in_review' then
    raise exception 'only a version waiting for Category check can be approved (this version is %)', v.state;
  end if;
  perform assert_checker(p_version_id, p_actor, 'approve');
  select string_agg(message, '; ') into problems
    from validate_sku_version(p_version_id) where level = 'error';
  if problems is not null then
    raise exception 'the system check fails: %', problems;
  end if;

  select id into prev_id from sku_version where sku_id = v.sku_id and state = 'published';
  if prev_id is not null then
    update sku_version set state = 'superseded' where id = prev_id;
    insert into review_event (sku_id, version_id, action, actor)
      values (v.sku_id, prev_id, 'superseded', p_actor);
  end if;

  update sku_version set state = 'published', published_at = now() where id = p_version_id;
  update sku set current_version_id = p_version_id,
                 status = case when status = 'draft' then 'current'::sku_status else status end
   where id = v.sku_id;
  insert into review_event (sku_id, version_id, action, actor, comment)
    values (v.sku_id, v.id, 'published', p_actor, p_comment);
end $$;

-- Taking a SKU out of (or back into) the live catalogue is a Category decision too.
create or replace function set_sku_discontinued(p_sku_id uuid, p_discontinued boolean, p_actor text, p_comment text default null)
returns void language plpgsql as $$
begin
  perform assert_checker(null, p_actor, case when p_discontinued then 'discontinue a live SKU' else 'reinstate a SKU' end);
  update sku set status = case when p_discontinued then 'discontinued'::sku_status
                               when current_version_id is not null then 'current'::sku_status
                               else 'draft'::sku_status end
   where id = p_sku_id;
  insert into review_event (sku_id, action, actor, comment)
    values (p_sku_id, case when p_discontinued then 'discontinued'::review_action else 'reinstated'::review_action end,
            p_actor, p_comment);
end $$;

-- Checkers who may approve their own work. Maker-checker keeps two people between a draft and the live
-- catalogue: whoever worked on a version can't approve it. The Category team can mark a checker as able to
-- approve their own versions too (PD, who both makes and checks in this prototype, asked for it on 10 Oct 2026).
-- Everyone else stays under the two-person rule. An approval of one's own version is recorded as such on the
-- review event, and the system check (the validation checklist and the construction rulebook) still has to pass.

alter table category_checker add column if not exists self_approve boolean not null default false;
update category_checker set self_approve = true where lower(name) = 'pd';

create or replace function can_self_approve(p_actor text) returns boolean language sql stable as $$
  select exists (select 1 from category_checker where lower(name) = lower(trim(p_actor)) and self_approve)
$$;

create or replace function assert_checker(p_version_id uuid, p_actor text, p_what text)
returns void language plpgsql as $$
begin
  if seeding() then return; end if;
  if not is_category_checker(p_actor) then
    raise exception 'Only someone from the Category team can % (maker-checker). "%" is not on the Category team.', p_what, coalesce(nullif(trim(p_actor), ''), 'creator');
  end if;
  if p_version_id is not null and lower(trim(p_actor)) = any(version_makers(p_version_id)) and not can_self_approve(p_actor) then
    raise exception 'You worked on this version, so another Category checker has to % it (maker-checker).', p_what;
  end if;
end $$;

-- approving publishes: as in 011, and an approval of one's own version says so
create or replace function publish_sku_version(p_version_id uuid, p_actor text, p_comment text default null)
returns void language plpgsql as $$
declare
  v        sku_version%rowtype;
  prev_id  uuid;
  problems text;
  own      boolean;
begin
  select * into v from sku_version where id = p_version_id for update;
  if v.state <> 'in_review' then
    raise exception 'only a version waiting for Category check can be approved (this version is %)', v.state;
  end if;
  perform assert_checker(p_version_id, p_actor, 'approve');
  own := lower(trim(p_actor)) = any(version_makers(p_version_id));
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
    values (v.sku_id, v.id, 'published', p_actor,
            case when own then 'Approved own change (maker and checker: ' || trim(p_actor) || ')' || coalesce(': ' || nullif(trim(p_comment), ''), '')
                 else p_comment end);
end $$;

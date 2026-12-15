-- The approval path, set on the platform (PD, 19 Oct 2026: "build it as almost like a configurable system on the
-- platform itself. Keep it open for now because I'm the only user right now"). For each kind of change: whether it
-- needs an approval, who gives it (the Category team) and whether a checker may approve their own work:
--   never       another checker has to (strict maker-checker)
--   if_allowed  only checkers the team lets approve their own work (category_checker.self_approve, migration 013)
--   always      any checker may (the path is open)
-- Catalogue releases to the design canvas go out only when someone on the path releases them: cyclical, when the
-- team is ready to go live, never by themselves (PD, 19 Oct 2026: "We don't need to keep automatic releases").

create table if not exists approval_step (
  action          text primary key,
  label           text not null,
  needs_approval  boolean not null default true,
  approvers       text not null default 'category_team' check (approvers in ('category_team')),
  own_work        text not null default 'if_allowed' check (own_work in ('never', 'if_allowed', 'always')),
  note            text,
  sort_order      int not null default 0,
  updated_by      text,
  updated_at      timestamptz not null default now()
);

insert into approval_step (action, label, needs_approval, own_work, note, sort_order) values
  ('sku.publish', 'A SKU version goes live, or is sent back', true, 'if_allowed', 'Category check: the version passes the system check first; a list price changes only this way.', 1),
  ('switch.make', 'An item is closed to new designs or discontinued', true, 'if_allowed', 'Anyone proposes (Claude too); refused while a project between booking and installation uses it.', 2),
  ('release.publish', 'A catalogue release goes to the design canvas', true, 'if_allowed', 'Released when the team is ready to go live; nothing is pushed by itself.', 3)
on conflict (action) do nothing;

-- may this actor approve this kind of change, for a version they may have worked on (null: no version)
create or replace function approval_allowed(p_action text, p_actor text, p_own boolean) returns text language plpgsql stable as $$
declare
  s approval_step%rowtype;
begin
  select * into s from approval_step where action = p_action;
  if not found or not s.needs_approval then return null; end if;
  if not is_category_checker(p_actor) then
    return format('Only someone from the Category team can do this ("%s" is not on it).', coalesce(nullif(trim(p_actor), ''), 'creator'));
  end if;
  if p_own and (s.own_work = 'never' or (s.own_work = 'if_allowed' and not can_self_approve(p_actor))) then
    return 'You worked on this version, so another Category checker has to do it (maker-checker).';
  end if;
  return null;
end $$;

-- the Category check reads the path: as before (migration 013), but its step can open or tighten it
create or replace function assert_checker(p_version_id uuid, p_actor text, p_what text)
returns void language plpgsql as $$
declare
  why text;
begin
  if seeding() then return; end if;
  why := approval_allowed('sku.publish', p_actor, p_version_id is not null and lower(trim(p_actor)) = any(version_makers(p_version_id)));
  if why is not null then
    raise exception '% (to %)', why, p_what;
  end if;
end $$;

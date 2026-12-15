-- The approval policy (PD, 21 Oct 2026, through the SpaceCraft session's list, "Lets do 1 to 3": "You set the rules (for
-- example, a price rise to the margin floor within 10% goes through), the agent sorts the rest by risk, and only
-- exceptions reach you. The policy stays yours to set").
--
-- approval_policy_rule  the rules PD sets: each off until he switches it on, with its settings. A version every change of
--                       which an enabled rule lets through is approved under the policy, by PD's click, through the
--                       normal approval (the system check, maker-checker); nothing is approved by itself
-- version_review        the pre-review of a version waiting for check, worked out against the SKU's live version: what
--                       changed, a risk grade and a one-line reason, the rules that would let it through, and an agent's
--                       one-line review when asked for (never automatically). A cache: recomputed when either changes
-- policy_approval       each version approved under the policy, with the rules and settings it matched, and its undo

create table if not exists approval_policy_rule (
  id          text primary key,
  label       text not null,
  why         text not null,
  params      jsonb not null default '{}',
  enabled     boolean not null default false,
  set_by      text,
  set_at      timestamptz,
  note        text,
  sort_order  int not null default 0
);

insert into approval_policy_rule (id, label, why, params, sort_order) values
  ('price_to_rule', 'A price raised to the price rule',
   'The only change is its price, raised by no more than the rise allowed, to a price inside the price rule''s window (its margin between the floor and the ceiling at the deepest discount).',
   '{"max_rise_pct": 10}', 1),
  ('cost_inputs_only', 'Cost inputs only',
   'The only change is what it costs us (its cost inputs, a buying price, or that it is bought); its price is the same.',
   '{}', 2),
  ('store_look', 'A store piece''s look',
   'A HomeLane Store piece whose only changes are how it looks: its colours, picture, notes, and the shape it is drawn as, at the same size and price.',
   '{}', 3),
  ('boards_stated', 'Boards stated',
   'The only change is a board stated where none was, and its price unchanged or inside the price rule''s window.',
   '{}', 4)
on conflict (id) do nothing;

create table if not exists version_review (
  version_id       uuid primary key references sku_version(id) on delete cascade,
  live_version_id  uuid,
  version_updated  timestamptz not null,
  grade            text not null check (grade in ('low', 'medium', 'high')),
  reason           text not null,
  changes          jsonb not null default '[]',
  would_rules      text[] not null default '{}',
  facts            jsonb not null default '{}',
  computed_at      timestamptz not null default now(),
  agent_review     text,
  agent_model      text,
  agent_cost_usd   numeric(10, 4),
  agent_at         timestamptz
);

create table if not exists policy_approval (
  id                   bigserial primary key,
  sku_id               uuid not null references sku(id),
  version_id           uuid not null references sku_version(id),
  previous_version_id  uuid references sku_version(id),
  rules                text[] not null,
  params               jsonb not null,
  reason               text,
  approved_by          text not null,
  approved_at          timestamptz not null default now(),
  undone_by            text,
  undone_at            timestamptz,
  restored_version_id  uuid references sku_version(id),
  requeued_version_id  uuid references sku_version(id)
);
create index if not exists policy_approval_sku_idx on policy_approval(sku_id);

-- A copy of a version's content as a new draft of its SKU (start_new_version, migration 041, from any version), made
-- by p_created_by. Undo uses it: an approved version is frozen, so going back means a new version with the old content.
create or replace function copy_version(p_src uuid, p_created_by text)
returns uuid language plpgsql as $$
declare
  src    sku_version%rowtype;
  new_id uuid;
begin
  select * into src from sku_version where id = p_src;
  if not found then raise exception 'no version to copy'; end if;
  insert into sku_version (sku_id, version_no, label, generator_key, mount, width_mm, depth_mm,
                           height_mm, placement, geometry, pricing_model, pricing, notes, created_by)
  select sku_id, (select max(version_no) + 1 from sku_version where sku_id = src.sku_id), label,
         generator_key, mount, width_mm, depth_mm, height_mm, placement, geometry,
         pricing_model, pricing, notes, p_created_by
    from sku_version where id = src.id
  returning id into new_id;
  insert into sku_parameter (version_id, key, label, type, scope, unit, min_value, max_value, step, options, default_value, sort_order)
    select new_id, key, label, type, scope, unit, min_value, max_value, step, options, default_value, sort_order from sku_parameter where version_id = src.id;
  insert into sku_material_slot (version_id, slot_key, label, substrate_code, default_shade_code, sort_order)
    select new_id, slot_key, label, substrate_code, default_shade_code, sort_order from sku_material_slot where version_id = src.id;
  insert into sku_slot_option (version_id, slot_key, finish_code, shade_code)
    select new_id, slot_key, finish_code, shade_code from sku_slot_option where version_id = src.id;
  insert into sku_hardware (version_id, hardware_code, component, qty_rule, model, part_no)
    select new_id, hardware_code, component, qty_rule, model, part_no from sku_hardware where version_id = src.id;
  insert into sku_interface (version_id, interface_code, role, spec)
    select new_id, interface_code, role, spec from sku_interface where version_id = src.id;
  insert into sku_version_asset (version_id, role, asset_id, meta)
    select new_id, role, asset_id, meta from sku_version_asset where version_id = src.id;
  insert into field_evidence (version_id, field_path, value, reference_id, locator, quote, method, confidence, agent_run_id, confirmed_by, confirmed_at)
    select new_id, field_path, value, reference_id, locator, quote, method, confidence, agent_run_id, confirmed_by, confirmed_at
      from field_evidence where version_id = src.id;
  return new_id;
end $$;

-- Undo an approval made under the policy, while the version it approved is still the SKU's live one and nothing else is
-- open on it: the SKU goes back to the version that was live before (as a new version with that content: approved
-- versions are frozen), the policy-approved one is withdrawn (superseded), and its change waits for a Category check again
-- as a new version sent by whoever sent it before. A Category checker undoes it; each step is a review event.
create or replace function undo_policy_approval(p_approval_id bigint, p_actor text)
returns jsonb language plpgsql as $$
declare
  a         policy_approval%rowtype;
  v         sku_version%rowtype;
  prev_no   int;
  sent      text;
  restored  uuid;
  requeued  uuid;
begin
  select * into a from policy_approval where id = p_approval_id for update;
  if not found then raise exception 'no such approval under the policy'; end if;
  if a.undone_at is not null then raise exception 'this approval was undone already'; end if;
  perform assert_checker(null, p_actor, 'undo an approval');
  select * into v from sku_version where id = a.version_id for update;
  if v.state <> 'published' or (select current_version_id from sku where id = a.sku_id) is distinct from v.id then
    raise exception 'v% is no longer the live version, so its approval can no longer be undone', v.version_no;
  end if;
  if exists (select 1 from sku_version where sku_id = a.sku_id and state in ('draft', 'in_review')) then
    raise exception 'this SKU has a version open; finish or discard it first';
  end if;
  if a.previous_version_id is null then raise exception 'there was no live version before it to go back to'; end if;
  select version_no into prev_no from sku_version where id = a.previous_version_id;
  select actor into sent from review_event where version_id = v.id and action = 'submitted' order by created_at desc, id desc limit 1;

  -- the version live before, again
  restored := copy_version(a.previous_version_id, p_actor);
  update sku_version set state = 'superseded' where id = v.id;
  update sku_version set state = 'published', submitted_at = now(), published_at = now() where id = restored;
  update sku set current_version_id = restored where id = a.sku_id;
  insert into review_event (sku_id, version_id, action, actor, comment)
    values (a.sku_id, v.id, 'superseded', p_actor, 'Withdrawn: its approval under PD''s approval policy was undone');
  insert into review_event (sku_id, version_id, action, actor, comment)
    values (a.sku_id, restored, 'published', p_actor, format('Undone: back to v%s, as it was live before the approval policy approved v%s', prev_no, v.version_no));

  -- its change, back for a Category check (made by its maker, sent by its sender: maker-checker holds)
  requeued := copy_version(v.id, coalesce(v.created_by, sent, p_actor));
  update sku_version set edited_by = v.edited_by where id = requeued;
  update sku_version set state = 'in_review', submitted_at = now() where id = requeued;
  insert into review_event (sku_id, version_id, action, actor, comment)
    values (a.sku_id, requeued, 'submitted', coalesce(sent, v.created_by, p_actor), format('Back for Category check: the approval of v%s under PD''s approval policy was undone by %s', v.version_no, p_actor));

  update policy_approval set undone_by = p_actor, undone_at = now(), restored_version_id = restored, requeued_version_id = requeued where id = a.id;
  return jsonb_build_object('restored_version_id', restored, 'requeued_version_id', requeued, 'withdrawn_version_id', v.id);
end $$;

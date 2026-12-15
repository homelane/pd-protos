-- Price lists by date and city, and a price owner separate from the Category check (PD's list, 20 Oct 2026). The list
-- price on a SKU's live version is the Category team's (it changes only through a new version); a price list adjusts it
-- for a city, or every city, from a date: surcharges on all SKUs or a category, and a SKU's own price where the city
-- needs one (core pricelist.ts). A list goes live when a price owner approves it, on the approval path's price.publish
-- step; the Category team doesn't approve prices, and a price owner doesn't approve SKUs.

create table if not exists price_owner (
  name         text primary key,
  added_by     text not null,
  self_approve boolean not null default false,
  created_at   timestamptz not null default now()
);
create unique index if not exists price_owner_lower_idx on price_owner (lower(name));
-- PD is the only user (PD, 19 Oct 2026: the path stays open for now): he owns prices too, and may approve his own lists
insert into price_owner (name, added_by, self_approve) values ('PD', 'migration 042', true) on conflict do nothing;

create or replace function is_price_owner(p_actor text) returns boolean language sql stable as $$
  select exists (select 1 from price_owner where lower(name) = lower(trim(p_actor)))
$$;

alter table approval_step drop constraint if exists approval_step_approvers_check;
alter table approval_step add constraint approval_step_approvers_check check (approvers in ('category_team', 'price_owners'));
insert into approval_step (action, label, needs_approval, approvers, own_work, note, sort_order) values
  ('price.publish', 'A price list goes live (its city, dates and surcharges)', true, 'price_owners', 'if_allowed',
   'The price owner approves, not the Category check. A city price under its unit''s margin floor is refused.', 4)
on conflict (action) do nothing;

-- may this actor take this step: the Category team for the catalogue, the price owners for prices
create or replace function approval_allowed(p_action text, p_actor text, p_own boolean) returns text language plpgsql stable as $$
declare
  s approval_step%rowtype;
begin
  select * into s from approval_step where action = p_action;
  if not found or not s.needs_approval then return null; end if;
  if s.approvers = 'price_owners' then
    if not is_price_owner(p_actor) then
      return format('Only a price owner can do this ("%s" is not one).', coalesce(nullif(trim(p_actor), ''), 'creator'));
    end if;
    if p_own and (s.own_work = 'never' or (s.own_work = 'if_allowed'
        and not exists (select 1 from price_owner where lower(name) = lower(trim(p_actor)) and self_approve))) then
      return 'You made this price list, so another price owner has to approve it.';
    end if;
    return null;
  end if;
  if not is_category_checker(p_actor) then
    return format('Only someone from the Category team can do this ("%s" is not on it).', coalesce(nullif(trim(p_actor), ''), 'creator'));
  end if;
  if p_own and (s.own_work = 'never' or (s.own_work = 'if_allowed' and not can_self_approve(p_actor))) then
    return 'You worked on this version, so another Category checker has to do it (maker-checker).';
  end if;
  return null;
end $$;

create table if not exists price_list (
  id             serial primary key,
  name           text not null,
  city           text,                         -- null: every city
  effective_from date not null,
  effective_to   date,                         -- null: until a later list takes over
  status         text not null default 'draft' check (status in ('draft', 'in_review', 'published', 'retired')),
  notes          text,
  created_by     text not null,
  created_at     timestamptz not null default now(),
  edited_by      text[] not null default '{}',
  submitted_by   text, submitted_at timestamptz,
  approved_by    text, approved_at timestamptz,
  retired_by     text, retired_at timestamptz,
  comment        text                          -- the reason it was sent back or retired
);
create index if not exists price_list_live_idx on price_list (status, city, effective_from);

create table if not exists price_list_surcharge (
  id            serial primary key,
  price_list_id int not null references price_list(id) on delete cascade,
  applies_to    text not null default 'all',   -- 'all' or a category code
  pct           numeric,
  flat          numeric,
  reason        text not null
);

create table if not exists price_list_line (
  price_list_id int not null references price_list(id) on delete cascade,
  sku_id        uuid not null references sku(id),
  mrp           numeric not null check (mrp > 0),
  reason        text,
  primary key (price_list_id, sku_id)
);

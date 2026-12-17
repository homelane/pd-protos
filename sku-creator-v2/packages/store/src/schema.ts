// The store's tables (docs/v2-architecture.md, "The data model"). Costs and policy are rows that are never edited: a
// change writes a new row that replaces the old one in New. A price version is the set of rows it holds; only New's set
// can change, and only one New and one Latest exist at a time. Items are versioned on their own: a cost change never
// makes a new item version.
export const SCHEMA = `
create table if not exists kv (key text primary key, value jsonb not null, at text not null);

create table if not exists cost_rate (
  id serial primary key,
  key text not null, unit text not null, city text not null default '*',
  value double precision not null check (value >= 0),
  from_date text not null, source text not null, label text, assumed boolean not null default false,
  made_by text not null, made_at text not null,
  replaces int references cost_rate(id)
);

create table if not exists policy_row (
  id serial primary key,
  layer text not null check (layer in ('general', 'class', 'channel', 'brand', 'order', 'rule', 'offer', 'nucleus', 'list', 'hds', 'discount')),
  key text not null, value jsonb not null, source text not null,
  made_by text not null, made_at text not null,
  replaces int references policy_row(id)
);

create table if not exists price_version (
  id text primary key,
  state text not null check (state in ('new', 'latest', 'old')),
  parent text references price_version(id),
  cities jsonb not null, engine text not null, reason text not null,
  made_by text not null, made_at text not null,
  published_by text, published_at text, publish_note text,
  snapshot text
);
create unique index if not exists one_latest on price_version (state) where state = 'latest';
create unique index if not exists one_new on price_version (state) where state = 'new';

create table if not exists version_cost (
  version_id text not null references price_version(id), rate_id int not null references cost_rate(id),
  primary key (version_id, rate_id)
);
create table if not exists version_policy (
  version_id text not null references price_version(id), row_id int not null references policy_row(id),
  primary key (version_id, row_id)
);

create table if not exists version_check (
  id serial primary key, version_id text not null references price_version(id),
  content text not null, at text not null, ok boolean not null, result jsonb not null
);

create table if not exists item (
  sku_id text not null, version_id text not null,
  code text not null, name text not null, category_code text not null,
  data jsonb not null, hash text not null, source text not null, at text not null,
  primary key (sku_id, version_id)
);

-- which item version is live, and from which price version it joined
create table if not exists publication (
  sku_id text primary key, version_id text not null, code text not null,
  price_version text not null references price_version(id), at text not null, by text not null,
  foreign key (sku_id, version_id) references item(sku_id, version_id)
);

-- what consumers are sent on publish, content-addressed: no cost, no margin
create table if not exists snapshot (
  id text primary key, version_id text not null references price_version(id),
  data jsonb not null, bytes int not null, at text not null
);

-- a draft waiting for a person: an item version made by a person or an agent, its item check, who approved it
create table if not exists proposal (
  id serial primary key, kind text not null check (kind in ('item')),
  sku_id text not null, version_id text not null, code text not null,
  state text not null check (state in ('draft', 'checked', 'approved', 'published', 'refused')),
  made_by text not null, made_at text not null, reason text,
  -- the live item it was made from (its nearest family): where SpaceCraft's room, group and role come from
  from_code text,
  check_result jsonb, checked_at text, approved_by text, approved_at text, published_at text, refused_why text,
  foreign key (sku_id, version_id) references item(sku_id, version_id)
);

-- what consumers are told, in order; each consumer keeps its own cursor and catches up from it. No cost, no margin.
create table if not exists outbox (id serial primary key, at text not null, kind text not null, payload jsonb not null);
create table if not exists consumer_cursor (consumer text primary key, last_id int not null, at text not null);

create table if not exists change (
  id serial primary key, at text not null, who text not null, action text not null,
  version_id text, subject text not null, before jsonb, after jsonb, evidence text, reason text
);

-- rows are never edited or removed
create or replace function v2_refuse() returns trigger language plpgsql as $$
begin raise exception '% rows are never edited: write a new row that replaces it', tg_table_name; end $$;
drop trigger if exists cost_rate_frozen on cost_rate;
create trigger cost_rate_frozen before update or delete on cost_rate for each row execute function v2_refuse();
drop trigger if exists policy_row_frozen on policy_row;
create trigger policy_row_frozen before update or delete on policy_row for each row execute function v2_refuse();

-- only New's set of rows can change. One exception, additive: an item publish (v2.additive on) may add to Latest an
-- item's own cost row for a key Latest holds none of, which changes no other item's price
create or replace function v2_only_new() returns trigger language plpgsql as $$
declare st text; k text;
begin
  select state into st from price_version where id = coalesce(new.version_id, old.version_id);
  if st = 'new' then return coalesce(new, old); end if;
  if tg_op = 'INSERT' and tg_table_name = 'version_cost' and st = 'latest' and current_setting('v2.additive', true) = 'on' then
    select key into k from cost_rate where id = new.rate_id;
    if k like 'item.%' and not exists (select 1 from version_cost vc join cost_rate c on c.id = vc.rate_id where vc.version_id = new.version_id and c.key = k) then
      return new;
    end if;
  end if;
  raise exception 'price version % is %: only New changes', coalesce(new.version_id, old.version_id), st;
end $$;
drop trigger if exists version_cost_new on version_cost;
create trigger version_cost_new before insert or delete on version_cost for each row execute function v2_only_new();
drop trigger if exists version_policy_new on version_policy;
create trigger version_policy_new before insert or delete on version_policy for each row execute function v2_only_new();

-- phase 4. Masters: every board material, finish, shade (with its look) and hardware make. A change writes a new row
-- and moves the current pointer, so it can be undone by moving the pointer back. Masters are versioned on their own,
-- as items are: a shade's look or name moves no price.
create table if not exists master_row (
  id serial primary key,
  kind text not null check (kind in ('material', 'finish', 'shade', 'hardware')),
  code text not null, data jsonb not null,
  state text not null check (state in ('live', 'closed', 'discontinued')),
  source text not null, made_by text not null, made_at text not null,
  replaces int references master_row(id)
);
create table if not exists master_current (kind text not null, code text not null, row_id int not null references master_row(id), primary key (kind, code));
drop trigger if exists master_row_frozen on master_row;
create trigger master_row_frozen before update or delete on master_row for each row execute function v2_refuse();

-- a rule's tier is a policy row of its own layer, so it changes only in New, as a cost does (stores from before phase 4).
-- The schema runs on every open, so this list carries every layer there is: one without 'offer' fails on a store that
-- holds a finish rule (6 Nov 2026: the store would not open again after the first rule was published)
alter table policy_row drop constraint if exists policy_row_layer_check;
alter table policy_row add constraint policy_row_layer_check check (layer in ('general', 'class', 'channel', 'brand', 'order', 'rule', 'offer', 'nucleus', 'list', 'hds', 'discount'));
-- an undo is a change of its own, pointing at the change it takes back
alter table change add column if not exists undoes int;

-- phase 5. An agent's run: what it was asked, each model call and tool call, what it cost, what it made. Agents act
-- under their own names (agent:engineer), through the same functions people's screens call.
create table if not exists agent_run (
  id serial primary key, agent text not null, model text not null, trigger text not null, input jsonb not null,
  state text not null check (state in ('running', 'done', 'failed', 'stopped')),
  started_at text not null, ended_at text, turns int not null default 0,
  tokens_in int not null default 0, tokens_out int not null default 0, cache_read int not null default 0, cache_write int not null default 0,
  cost_usd double precision not null default 0, result jsonb, error text, by text not null
);
create table if not exists agent_step (
  id serial primary key, run_id int not null references agent_run(id), n int not null, at text not null,
  kind text not null check (kind in ('model', 'tool')), name text, input jsonb, output jsonb, ms int not null default 0,
  cost_usd double precision not null default 0
);
-- what made a proposal, the Checker's grade of it and what it found, and the evidence for each value
alter table proposal add column if not exists run_id int;
alter table proposal add column if not exists risk text;
alter table proposal add column if not exists findings jsonb;
alter table proposal add column if not exists evidence jsonb;

-- each item's SAP fields: code's, the ERP mapper's over them, a person's approval
create table if not exists erp_mapping (
  id serial primary key, sku_id text not null, version_id text not null, code text not null, fields jsonb not null,
  state text not null check (state in ('proposed', 'approved', 'replaced')),
  made_by text not null, made_at text not null, approved_by text, approved_at text, run_id int
);
-- the Checker's sweeps of the whole catalogue on Latest
create table if not exists sweep (id serial primary key, at text not null, version_id text not null, ms int not null, items int not null, counts jsonb not null, findings jsonb not null, by text not null);

-- finishes offered by rule (5 Nov 2026): a rule is a policy row of its own layer, changed in New as a cost is
alter table policy_row drop constraint if exists policy_row_layer_check;
alter table policy_row add constraint policy_row_layer_check check (layer in ('general', 'class', 'channel', 'brand', 'order', 'rule', 'offer', 'nucleus', 'list', 'hds', 'discount'));

-- roles and people (5 Nov 2026): every person and agent is a member with one role, a set of capabilities the server
-- checks on every read of costs and every write. A passcode is a salted hash; epoch ends a person's sessions.
create table if not exists role (
  key text primary key, name text not null, about text not null default '', caps jsonb not null, scope jsonb not null default '[]'::jsonb,
  built_in boolean not null default false, state text not null default 'live' check (state in ('live', 'removed')),
  made_by text not null, made_at text not null, changed_by text, changed_at text
);
create table if not exists person (
  id text primary key, name text not null unique, kind text not null check (kind in ('person', 'agent')),
  role text not null references role(key), state text not null check (state in ('active', 'off')),
  passcode text, epoch int not null default 0, made_by text not null, made_at text not null, last_seen text
);
-- the sales organisation (10 Nov 2026, discount system step 1): who reports to whom, at which level. A Sales Champ
-- (level 1) is a record only: never a person who signs in (PD, 10 Nov 2026). A manager (levels 2 to 4) may be linked to
-- the person who signs in as them.
create table if not exists org_member (
  id text primary key, name text not null unique, level int not null check (level between 1 and 4),
  reports_to text references org_member(id), person_id text unique references person(id),
  scope jsonb not null default '{}'::jsonb, cap_pct numeric check (cap_pct is null or (cap_pct >= 0 and cap_pct <= 100)),
  cap_rs numeric check (cap_rs is null or cap_rs >= 0), external_ref text,
  state text not null default 'active' check (state in ('active', 'off')), made_by text not null, made_at text not null
);
-- a change to a master by someone whose role doesn't approve its own: it waits for an approver
create table if not exists master_request (
  id serial primary key, kind text not null, code text not null, change jsonb not null,
  state text not null check (state in ('open', 'approved', 'refused', 'withdrawn')),
  made_by text not null, made_at text not null, reason text, source text not null,
  decided_by text, decided_at text, why text, applied int
);

-- change sets (6 Nov 2026): one change over many items (bulk), or a shade or finish retired with its replacement, as
-- one proposal a person checks, approves and publishes once. Each item's new version is a proposal of the set.
create table if not exists change_set (
  id serial primary key, kind text not null,
  title text not null, spec jsonb not null,
  state text not null check (state in ('draft', 'checked', 'approved', 'published', 'refused', 'undone')),
  made_by text not null, made_at text not null, reason text,
  check_result jsonb, checked_at text, approved_by text, approved_at text, published_at text, refused_why text
);
alter table proposal add column if not exists set_id int references change_set(id);
-- a new module's check-in by the core design team (7 Nov 2026), or its sending back with a reason
alter table proposal add column if not exists checked_in_by text;
alter table proposal add column if not exists checked_in_at text;
alter table proposal add column if not exists sent_back_by text;
-- the kinds a set may be: every one in this list, on every open (a shade card's set, 6 Nov 2026)
alter table change_set drop constraint if exists change_set_kind_check;
alter table change_set add constraint change_set_kind_check check (kind in ('bulk', 'retire', 'shades', 'masters', 'items', 'withdraw', 'close'));

-- the approval policy (6 Nov 2026): a rule, once someone has switched it or set its numbers; one not here is off
create table if not exists approval_rule (key text primary key, enabled boolean not null, params jsonb not null, changed_by text not null, changed_at text not null);

-- Nucleus's pricing (N9, 6 Nov 2026): its markups by module and product and the rules that turn a setting into its cores,
-- laminates and parts are policy rows of their own layer, changed in New as a cost is
alter table policy_row drop constraint if exists policy_row_layer_check;
alter table policy_row add constraint policy_row_layer_check check (layer in ('general', 'class', 'channel', 'brand', 'order', 'rule', 'offer', 'nucleus', 'list', 'hds', 'discount'));

-- price lists (7 Nov 2026): every other price as a multiplier on the version's own
alter table policy_row drop constraint if exists policy_row_layer_check;
alter table policy_row add constraint policy_row_layer_check check (layer in ('general', 'class', 'channel', 'brand', 'order', 'rule', 'offer', 'nucleus', 'list', 'hds', 'discount'));

-- a project's profit (PD, 7 Nov 2026): each design priced through V2 (SpaceCraft sends its lines), its revenue, cost and
-- margin worked out on Latest, kept as last worked out; where it is in its journey, and whether it was cancelled there
create table if not exists project (
  id text primary key, name text, source text not null, city text, brand text,
  stage text not null default 'quoted', cancelled boolean not null default false,
  lines jsonb not null, totals jsonb not null, price_version text not null, at text not null, by text not null
);
-- what a cancellation does at each stage (decision 25): of the projects that reach it, the share cancelled there; what
-- the customer has paid by then, what of it is refunded, and what of the project's cost is spent. Each an assumption
-- until HomeLane's terms and real cancellations replace it
create table if not exists cancel_stage (
  stage text primary key, ord int not null, label text not null,
  cancelled numeric not null, paid numeric not null, refunded numeric not null, cost_spent numeric not null,
  basis text not null, source text not null, at text not null, by text not null
);

-- a count for each table a process keeps in memory, moved on with every change to it, so a process knows in one read
-- whether what it holds is still so (7 Nov 2026: the whole HomeLane Store in V2, 32,600 live items, made reading them
-- again for every request most of its time). On Postgres another process may change them.
create table if not exists store_rev (name text primary key, n bigint not null);
insert into store_rev (name, n) values ('item', 1), ('publication', 1), ('version_cost', 1), ('version_policy', 1) on conflict (name) do nothing;
create or replace function v2_rev() returns trigger language plpgsql as $$
begin
  insert into store_rev (name, n) values (tg_table_name, 1) on conflict (name) do update set n = store_rev.n + 1;
  return null;
end $$;
drop trigger if exists item_rev on item;
create trigger item_rev after insert or update or delete on item for each statement execute function v2_rev();
drop trigger if exists publication_rev on publication;
create trigger publication_rev after insert or update or delete on publication for each statement execute function v2_rev();
-- a published version's rows don't change, but an item published joins its own cost rows to Latest (v2.additive)
drop trigger if exists version_cost_rev on version_cost;
create trigger version_cost_rev after insert or update or delete on version_cost for each statement execute function v2_rev();
drop trigger if exists version_policy_rev on version_policy;
create trigger version_policy_rev after insert or update or delete on version_policy for each statement execute function v2_rev();

-- a snapshot is kept whole, or as its difference from the snapshot before it (base), at most some steps from a whole one
-- (depth): 7 Nov 2026, a whole snapshot was 106 MB at 32,600 items, written again for every item published
alter table snapshot add column if not exists base text references snapshot(id);
alter table snapshot add column if not exists depth int not null default 0;

-- HomeLane's HDS lines as a policy layer (8 Nov 2026: an assumed cost is a list price times its line's cost to MRP).
-- the discount quota ledger (10 Nov 2026, discount system step 3): what each person holds and has used in a period.
-- The rule that sets the amounts is a price-version row; this is state, and it never goes below zero.
create table if not exists quota_account (
  member_id text not null references org_member(id), period text not null,
  allocated numeric not null default 0 check (allocated >= 0), used numeric not null default 0 check (used >= 0),
  primary key (member_id, period), check (used <= allocated)
);
create table if not exists quota_entry (
  id serial primary key, member_id text not null references org_member(id), period text not null,
  kind text not null check (kind in ('allocate', 'rollover', 'use', 'release', 'transfer_in', 'transfer_out')),
  amount numeric not null check (amount >= 0), ref text, counterpart text, rule text, who text not null, at text not null, note text
);
-- the discount request flow (10 Nov 2026, discount system step 4): a request for additional discount on a quote, who it
-- went to, what was decided, the grants that came of it, and a ledger of every step. State, not price-version rows.
create table if not exists discount_request (
  id serial primary key, quote text not null, requester text not null references org_member(id),
  lines jsonb not null, quote_snap jsonb not null, value numeric not null, amount numeric not null check (amount > 0), pct numeric not null,
  reason_code text, reason_text text,
  state text not null check (state in ('pending', 'granted', 'declined', 'cancelled', 'refused')),
  approver text references org_member(id), needed_level int, due_at text, escalations int not null default 0, flagged boolean not null default false,
  decision text check (decision in ('approved', 'countered', 'declined')), decided_by text references org_member(id), decided_at text, decided_amount numeric, decline_reason text,
  refused_why text, rule_version text, raised_by text not null, raised_at text not null
);
create table if not exists discount_grant (
  id serial primary key, request_id int not null references discount_request(id), quote text not null, member_id text not null references org_member(id),
  amount numeric not null check (amount > 0), pct numeric not null, quote_value numeric not null,
  given_by text not null references org_member(id), quota_member text not null references org_member(id), quota_period text not null,
  granted_at text not null, expires_at text not null,
  state text not null default 'active' check (state in ('active', 'applied', 'expired', 'void')), applied_ref text, ended_at text, ended_why text
);
create table if not exists discount_event (
  id serial primary key, request_id int not null references discount_request(id),
  kind text not null, actor text not null, at text not null, note text, rule text, data jsonb
);
create index if not exists discount_request_state on discount_request (state, approver);
create index if not exists discount_grant_quote on discount_grant (quote, state);
-- The 3D platform (docs/3d-platform.md, 14 Nov 2026): each model kept by what makes it (the item version, its setting, its
-- generator and the geometry code's revision), the queue of jobs that make them, and the marks people set on what needs a
-- model and which drawn model they agree with. Kept models are made again from the item; the files are in .data/models.
create table if not exists item_model (
  hash text primary key, sku_id text not null, version_id text not null, setting_hash text not null, generator_key text not null,
  rev text not null, route text not null, ok boolean not null, report jsonb not null, files jsonb not null,
  made_by text not null, made_at text not null, ms int not null
);
create index if not exists item_model_version on item_model (version_id, setting_hash);
create table if not exists model_job (
  id serial primary key, sku_id text not null, version_id text not null, code text not null,
  setting jsonb not null, setting_hash text not null, target text,
  why text not null check (why in ('preview', 'publish', 'repair', 'batch', 'rebuild')),
  state text not null check (state in ('queued', 'running', 'done', 'failed', 'skipped')),
  by text not null, at text not null, started_at text, done_at text, ms int, error text, model text, batch text
);
create index if not exists model_job_queue on model_job (state, id);
create table if not exists model_mark (
  scope text not null check (scope in ('category', 'item')), key text not null, kind text not null check (kind in ('need', 'approval')),
  value text not null, version_id text, by text not null, at text not null, reason text,
  primary key (scope, key, kind)
);
-- an item's uploaded model (PD, 23 Nov 2026: "let V2 keep uploaded GLBs and swap in real beds"): a mark of kind upload,
-- its value the uploaded model's hash in item_model, for that version; the check widened as the layers' is below
alter table model_mark drop constraint if exists model_mark_kind_check;
alter table model_mark add constraint model_mark_kind_check check (kind in ('need', 'approval', 'upload'));
-- Every add of this check above names every layer: the schema runs whole on each open, and a check naming fewer layers
-- than rows already hold would fail it (a store with an hds or list row could not be opened again)
alter table policy_row drop constraint if exists policy_row_layer_check;
alter table policy_row add constraint policy_row_layer_check check (layer in ('general', 'class', 'channel', 'brand', 'order', 'rule', 'offer', 'nucleus', 'list', 'hds', 'discount'));
`;

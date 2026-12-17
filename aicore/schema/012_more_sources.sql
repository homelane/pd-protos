-- AICore 012: Timeline, the website and SKU Creator (16 Oct 2026). Read-only, like every source.
-- SpaceCraft v5 keeps no sessions (it writes nothing; a hand-off to the website lead is not built yet): nothing to read.
-- What these apps send Homebook (the website's estimates and visits, Timeline's plan of record) is already in
-- ledger_event; the views at the end read it from there.

insert into source_system (id, name, kind, location, note) values
  ('sku-creator-api', 'SKU Creator, its server', 'catalogue', 'http://127.0.0.1:4100', 'Evidence, approvals, version states, releases and the rate card, read over its API while it runs')
  on conflict (id) do nothing;
update source_system set location = 'Timeline Alterego/server/data/plans.json', note = 'Saved plans. The plan of record is on Homebook (plan.set)' where id = 'timeline';
update source_system set location = 'AEO Web Alterego/web/.data, .data-dc', note = 'Lead steps (leads.json) and page events (events.jsonl). Estimates and visits are on Homebook' where id = 'website';
update source_system set note = 'Stateless: keeps no sessions, so AICore reads nothing from it' where id = 'spacecraft-v5';

-- ---- Timeline ----
create table timeline_plan (
  id              text primary key,                -- 'tplan:<Timeline''s uuid>'
  customer_code   text,                            -- Homebook customer id (Ben-T-…) or a mock OMS id
  home_id         text references home(id),
  name            text,
  quote_uuid      text,                            -- the quote it was planned from (Timeline's quote id)
  version_label   text,
  move_in         date,                            -- the move-in date it was planned to
  overrides       jsonb,                           -- durations and dates the planner changed
  compare_with    jsonb,                           -- other quotes it was compared with
  has_quote_copy  boolean,                         -- an uploaded quote kept with the plan
  run_today       date,                            -- the day the plan was last worked out
  tier            text,                            -- the programme: A, B, C (45, 55, 75 days)
  programme_days  integer,
  verdict         text,                            -- whether the move-in date can be met
  earliest_move_in date,
  slack_days      integer,
  stage           text,
  created_at      timestamptz,
  updated_at      timestamptz,
  src_system text not null, src_ref text, src_hash text, run_id bigint, raw jsonb
);
comment on table timeline_plan is 'A plan saved in Timeline: a quote and a move-in date worked back into a programme, with its verdict. The plan of record Timeline publishes is a Homebook plan.set event (v_plan_of_record).';

-- ---- the website ----
create table web_lead_event (
  id          text primary key,                    -- 'weblead:<brand>:<hash of the record>'
  brand       text not null,                       -- homelane, designcafe
  at          timestamptz not null,
  kind        text not null,                       -- gate-start, gate-verified, booking, plan-reminder, callback
  page        text,
  source      jsonb,                               -- referrer, utm, the AI assistant it came from
  detail      jsonb,                               -- the brief at the gate, a booking, a reminder plan, a question (personal fields dropped)
  src_system text not null, src_ref text, src_hash text, run_id bigint, raw jsonb
);
create index web_lead_event_at on web_lead_event (brand, at);
comment on table web_lead_event is 'A step a website visitor took towards becoming a lead: the price gate started and verified, a studio visit booked, a plan reminder, a callback. No phone number is kept. The Homebook id is not on the website''s side: the lead itself is order.created on Homebook.';

create table web_event (
  id          text primary key,                    -- 'webev:<brand>:<hash of the line>'
  brand       text not null,
  at          timestamptz not null,
  visitor     text,                                -- the site's own random visitor id
  session     text,
  page        text,
  event       text not null,                       -- page_view, scroll, widget, next_step, ladder, clear, bot
  data        jsonb,
  ladder      integer,                             -- the rung of the persona ladder the visitor was on
  top_persona text,                                -- saver, analyst, visionary, sprinter
  persona_mix jsonb,
  src_system text not null, src_ref text, src_hash text, run_id bigint
);
create index web_event_visitor on web_event (brand, visitor, at);
comment on table web_event is 'What visitors did on the website, page by page: views, scrolls, widgets, the next step offered, the persona ladder. Visitors are the site''s random ids, never a person.';

-- ---- SKU Creator ----
create table sku_version_state (
  id            text primary key,                  -- 'skuv:<code>:v<no>'
  code          text not null,                     -- SKU code
  sku_id        text,                              -- AICore's sku, when the SKU is in a release AICore has read
  version_no    integer not null,
  state         text,                              -- draft, submitted, published, superseded, rejected…
  is_current    boolean,                           -- the version the catalogue sells
  pricing_model text,
  pricing       jsonb,                             -- {mrp} or a rate per running foot, as SKU Creator holds it
  size_mm       jsonb,                             -- width, depth, height
  submitted_at  timestamptz,
  published_at  timestamptz,
  src_system text not null, src_ref text, src_hash text, run_id bigint
);
comment on table sku_version_state is 'Each SKU''s latest version in SKU Creator and where it stands in approval (a draft not yet in a release included).';

create table sku_evidence (
  id            text primary key,                  -- 'skuev:<code>:v<no>:<field path>'
  code          text not null,
  sku_id        text,
  version_no    integer,
  field_path    text not null,                     -- width_mm, param.x, pricing…
  value         jsonb,
  method        text,                              -- ai_extracted, heuristic, manual, derived, default, estimated
  confidence    text,
  reference     text,                              -- the document it came from (title)
  locator       text,                              -- where in it
  quote         text,                              -- the words it rests on
  confirmed_by  text,
  confirmed_at  timestamptz,
  src_system text not null, src_ref text, src_hash text, run_id bigint
);
create index sku_evidence_code on sku_evidence (code);
comment on table sku_evidence is 'Why each value of a SKU''s latest version is what it is: the method, its confidence, and the document, place and words it came from. A value with no confirmed_by is the AI''s or a rule''s, not yet a person''s.';

create table sku_review_event (
  id          text primary key,                    -- 'skurev:<SKU Creator''s event id>'
  code        text not null,
  sku_id      text,
  version_no  integer,
  action      text not null,                       -- created, submitted, rejected, published, superseded, recalled, discontinued, reinstated…
  actor       text,
  comment     text,
  at          timestamptz not null,
  src_system text not null, src_ref text, src_hash text, run_id bigint
);
create index sku_review_event_code on sku_review_event (code, at);
comment on table sku_review_event is 'The approval trail of each SKU: who submitted, approved (published), rejected or recalled which version, when. SKU Creator returns the latest 50 per SKU.';

create table rate_card (
  id          text primary key,                    -- 'ratecard:<SKU Creator''s id>', e.g. ratecard:market-2026-10
  title       text,
  compiled    date,
  gst_pct     numeric,
  policy      jsonb,                               -- discount band, margin floor, target and ceiling
  body        jsonb,                               -- boards, finishes, liner, stone, edge band, hardware, labour, delivery, pricing
  src_system text not null, src_ref text, src_hash text, run_id bigint
);
comment on table rate_card is 'The market rate card SKU Creator costs SKUs with, and the pricing policy (margin floor and discount bands; values not in this copy) every quote keeps to.';

create table catalogue_release_log (
  id            text primary key,                  -- 'release:<no>', as catalogue_release
  no            integer not null unique,
  released_at   timestamptz,
  released_by   text,
  trigger_kind  text,                              -- manual, a publish, a discontinuation…
  item_count    integer,
  retired_count integer,
  changes       jsonb,                             -- added, changed, removed SKUs (codes and prices)
  src_system text not null, src_ref text, src_hash text, run_id bigint
);
comment on table catalogue_release_log is 'Every catalogue release SKU Creator made (its latest 20): who released it, why, and what it added, changed or removed. catalogue_release holds the SKUs of the release SpaceCraft runs on.';

-- ---- what these apps put on Homebook ----
create view v_web_estimate as
select e.id, e.customer_code, e.home_id, e.at, e.data->>'tier' as tier, (e.data->'range'->>0)::bigint as low_inr, (e.data->'range'->>1)::bigint as high_inr,
  e.data->>'config' as config, (e.data->>'sqft')::int as sqft, e.data->'rooms' as rooms, e.data->>'budgetBand' as budget_band
from ledger_event e where e.type = 'lead.estimate';
comment on view v_web_estimate is 'The estimate each website lead saw before the studio visit, as the website sent it to Homebook.';

create view v_plan_of_record as
select e.id, e.customer_code, e.home_id, e.at, e.data->>'by' as by_app, e.data->>'tier' as tier, (e.data->>'window')::int as window_days,
  e.data->>'quoteUuid' as quote_uuid, e.data->>'earliestMoveIn' as earliest_move_in, e.data->>'moveIn' as move_in, jsonb_array_length(coalesce(e.data->'tasks', '[]'::jsonb)) as tasks
from ledger_event e where e.type = 'plan.set';
comment on view v_plan_of_record is 'Each plan of record published to Homebook (Timeline''s plan.set): its programme, the quote behind it, the move-in date and how many tasks.';

-- AICore 003: who and where. A customer, the homes (projects) they have, and Homebook's events for each, kept whole.
-- Identifiers: Homebook's orderId is the CUSTOMER id (Ben-T-30200000NN; a quote's Ben-P-… is the customer id too); the
-- OrderWise order number (8629…) sits inside order.created. SpaceCraft knows a home by its project key (roster-ben-t-…,
-- tmp-…, <plan>-<sample id>) and a sample customer by its key (mehta). external_ref holds every one of these.

create table customer (
  id            text primary key,                -- 'customer:ben-t-3020000002', 'customer:hl-5233', 'customer:new-k3x9'
  tenant_id     text not null references tenant(id),
  code          text not null,                   -- the id people use: Ben-T-3020000002, HL-5233 (a sample), NEW-… (a clean start)
  kind          text not null check (kind in ('test','sample','temp','lead','customer')),
  display_name  text,                            -- test homes are nameless (their code); samples carry their demo names
  city          text,
  first_seen_at timestamptz,
  src_system text not null, src_ref text, src_hash text, run_id bigint, raw jsonb,
  unique (tenant_id, code)
);
comment on table customer is 'A customer, by the id on their quotes and in Homebook. No phone numbers or emails are kept in AICore.';
comment on column customer.kind is 'test: a Homebook test journey (Ben-T-…); sample: a SpaceCraft demo customer; temp: a temporary SpaceCraft home''s customer; lead: from the website before a Homebook home.';

create table home (
  id            text primary key,                -- 'home:ben-t-3020000002' (a Homebook home), 'home:sc-lakeside-3bhk-hl-4821' (a SpaceCraft project only)
  tenant_id     text not null references tenant(id),
  customer_id   text references customer(id),
  code          text not null,                   -- Homebook customer id, or SpaceCraft's project key when Homebook has none
  source        text not null check (source in ('homebook','spacecraft')),
  name          text,
  city          text,
  project       text,                            -- society or building
  bhk           text,
  sqft          numeric,
  order_no      text,                            -- OrderWise order number (8629…), when Homebook has one
  stage         text,                            -- Homebook stage: design, booked, production, installing, handed_over…
  status        text,
  budget_inr    bigint,                          -- what the customer pays, as the brief or order value says
  order_value_inr bigint,
  move_in       date,
  designer      text,
  showroom      text,
  src_system text not null, src_ref text, src_hash text, run_id bigint, raw jsonb,
  unique (tenant_id, code)
);
create index home_customer on home (customer_id);
comment on table home is 'A home being designed and built: a Homebook order, or a SpaceCraft project that Homebook does not know (a sample or temporary home).';

create table ledger_event (
  id            text primary key,                -- Homebook's event id
  seq           bigint,                          -- Homebook's order of arrival
  home_id       text references home(id),
  customer_code text not null,                   -- Homebook orderId (the customer id)
  type          text not null,                   -- e.g. design.version, quote.version, bom.version, customer.persona_updated, plan.set
  domain        text not null,                   -- the part before the first dot: design, quote, customer, order, task, payment…
  at            timestamptz not null,            -- when it happened (the sandbox clock)
  received_at   timestamptz,
  actor         jsonb,
  source        text,                            -- which app wrote it: website, spacecraft, timeline, recorder, insitepro, customer…
  reason        text,
  data          jsonb,
  src_system text not null, src_ref text, src_hash text, run_id bigint
);
create index ledger_event_home on ledger_event (home_id, at);
create index ledger_event_type on ledger_event (type, at);
comment on table ledger_event is 'Every Homebook event, as written, for the homes AICore knows. Homebook stays the record; this is a copy to query beside the designs and briefs.';

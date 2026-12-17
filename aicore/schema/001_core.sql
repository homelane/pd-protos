-- AICore 001: tenants, source systems, ingest runs and cross-system references.
-- Conventions for every table in AICore:
--   * id: text, derived from the source's own natural key (e.g. 'home:ben-t-3020000002'), so a re-run finds the same row.
--   * src_system / src_ref / src_hash / run_id: where the row came from, the source's own id or path, a hash of what was
--     read (a re-run that finds the same hash changes nothing), and the ingest run that last wrote it.
--   * raw: the source record as read, kept beside the clean columns so nothing is lost.
--   * money in whole rupees (inr, bigint), lengths in millimetres (mm, integer), times as timestamptz.
--   * versions (brief_version, design_version, quote, bom) are new rows, never overwritten.

create table tenant (
  id          text primary key,                 -- 'homelane', 'designcafe'
  name        text not null,
  created_at  timestamptz not null default now()
);
comment on table tenant is 'A brand that runs on AICore: HomeLane, DesignCafe, and later partner companies. Every top-level record belongs to one.';
insert into tenant (id, name) values ('homelane', 'HomeLane'), ('designcafe', 'DesignCafe');

create table source_system (
  id          text primary key,                 -- 'homebook', 'spacecraft-v3', 'spacecraft-v4', 'sku-creator', ...
  name        text not null,
  kind        text not null check (kind in ('ledger','app','catalogue','sample','derived')),
  location    text,                             -- URL or folder it is read from
  note        text
);
comment on table source_system is 'An app or store AICore reads from. Each row in AICore names one in src_system.';
insert into source_system (id, name, kind, location, note) values
  ('homebook',       'Homebook (our order ledger, was Roster)', 'ledger',    'http://127.0.0.1:5280', 'Sandbox ledger: test journeys Ben-T-30200000NN'),
  ('spacecraft-v3',  'SpaceCraft v3, designer canvas',           'app',       'SpaceCraft Alterego/spacecraft-homes, spacecraft-plans', null),
  ('spacecraft-v4',  'SpaceCraft v4, design agent',              'app',       'SpaceCraft Alterego/prototype-4/.data/library', null),
  ('spacecraft-v5',  'SpaceCraft v5, customer kitchen widget',   'app',       'SpaceCraft Alterego/prototype-5', null),
  ('sku-creator',    'SKU Creator catalogue',                    'catalogue', 'SpaceCraft Alterego/prototype-3/data/hl_catalogue.js (its export)', null),
  ('spacecraft-sample', 'SpaceCraft sample briefs (data/personas.js)', 'sample', 'SpaceCraft Alterego/prototype-3/data/personas.js', 'Demo customers, some standing for Homebook test IDs'),
  ('timeline',       'Timeline',                                  'app',       'http://127.0.0.1:5190', null),
  ('website',        'AEO website',                               'app',       'AEO Web Alterego/web/.data', null),
  ('aicore',         'AICore itself',                             'derived',   null, 'Worked out from the other sources: the current brief');

create table ingest_run (
  id           bigserial primary key,
  started_at   timestamptz not null default now(),
  finished_at  timestamptz,
  sources      jsonb not null default '[]',     -- which sources this run read
  status       text not null default 'running' check (status in ('running','done','failed')),
  error        text
);
comment on table ingest_run is 'One run of the pipeline (npm run ingest). Every row it writes carries its id in run_id.';

create table ingest_stat (
  run_id      bigint not null references ingest_run(id) on delete cascade,
  source      text not null references source_system(id),
  tbl         text not null,
  inserted    integer not null default 0,
  updated     integer not null default 0,
  unchanged   integer not null default 0,
  skipped     integer not null default 0,
  note        text,
  primary key (run_id, source, tbl)
);
comment on table ingest_stat is 'Per run, per source, per table: rows inserted, updated, unchanged and skipped (with why).';

create table ingest_issue (
  id          bigserial primary key,
  run_id      bigint not null references ingest_run(id) on delete cascade,
  source      text not null references source_system(id),
  src_ref     text,
  level       text not null check (level in ('warn','error')),
  message     text not null,
  at          timestamptz not null default now()
);
comment on table ingest_issue is 'Something the pipeline could not map cleanly: a record skipped, a key missing, a unit with no SKU. Read it after a run.';

create table external_ref (
  entity      text not null,                    -- 'customer', 'home', 'design', 'plan', ...
  entity_id   text not null,                    -- the AICore id
  system      text not null references source_system(id),
  kind        text not null,                    -- what the id is in that system: 'customer_id', 'order_id', 'home_file', 'customer_key', 'sample_id', 'temp_id'
  external_id text not null,
  primary key (system, kind, external_id),
  unique (entity, entity_id, system, kind, external_id)
);
create index external_ref_entity on external_ref (entity, entity_id);
comment on table external_ref is 'Every id an entity has in another system: a home is Ben-T-3020000002 in Homebook, roster-ben-t-3020000002.json and tmp-open-kitchen in SpaceCraft, mehta in the sample briefs.';

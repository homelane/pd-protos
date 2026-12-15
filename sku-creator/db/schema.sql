-- =============================================================================
-- SKU Creator: catalogue SKU definition schema (PostgreSQL 16+, runs on PGlite)
--
-- One SKU = a stable identity (sku) + immutable, numbered versions (sku_version).
-- A version is the full definition: dimensions, geometry recipe, parameters,
-- finish slots, hardware, interfaces to other SKUs, assets, pricing, and the
-- evidence behind every stated value.
--
-- Four kinds of SKU, by how their geometry is made:
--   parametric  generated from parameters (kitchen/wardrobe modules)
--   hosted      generated from the thing it attaches to (false ceiling, curtains)
--   fixed       a fixed object: brand model, AI mesh or proxy (appliances, sofas)
--   surface     a material applied to a wall/floor/ceiling (paint, wallpaper)
--
-- Hard rules enforced here, not only in the app:
--   * published versions are immutable (triggers)
--   * one published and at most one open (draft/in_review) version per SKU
--   * publish runs validate_sku_version(); any 'error' blocks it
--   * AI-extracted values need human confirmation before publish
--   * the room-builder feed (v_catalogue) only ever shows status = 'current'
--
-- Units: millimetres for all dimensions, INR for all prices.
-- =============================================================================

-- ---------------------------------------------------------------- enums -----

create type sku_kind        as enum ('parametric', 'hosted', 'fixed', 'surface');
create type sku_status      as enum ('draft', 'current', 'discontinued', 'archived');
create type version_state   as enum ('draft', 'in_review', 'published', 'superseded');
create type mount_type      as enum ('floor', 'wall', 'ceiling', 'countertop', 'hosted', 'none');
create type param_type      as enum ('number', 'enum', 'boolean', 'text');
-- 'host' parameters are supplied by the room at placement time (e.g. the room
-- size a false ceiling is generated for); the creator only previews them.
create type param_scope     as enum ('sku', 'host');
create type asset_role      as enum ('model', 'model_lod1', 'model_lod2', 'plan_symbol',
                                     'elevation', 'thumbnail', 'usdz', 'dxf');
create type reference_type  as enum ('cid', 'pid', 'spec_sheet', 'photo', 'brochure',
                                     'drawing', 'url', 'catalogue_doc', 'sample', 'other');
create type evidence_method as enum ('ai_extracted', 'heuristic', 'manual', 'derived', 'default');
create type interface_role  as enum ('provides', 'requires');
create type pricing_model   as enum ('fixed', 'per_length', 'per_area', 'composite');
create type review_action   as enum ('created', 'submitted', 'rejected', 'published',
                                     'superseded', 'new_version', 'discontinued', 'reinstated');
create type agent_name      as enum ('classify', 'extract', 'geometry', 'material', 'render', 'critic');
create type run_status      as enum ('running', 'succeeded', 'failed', 'skipped');

-- --------------------------------------------------- controlled vocabulary --
-- Seeded from the catalogue KB ontology (graph.json); ontology_id links back.
-- A null ontology_id means the value is new here and not yet in the KB.

create table product_line (
  code        text primary key,
  name        text not null,
  ontology_id text unique
);

create table category (
  id                bigint generated always as identity primary key,
  code              text not null unique check (code ~ '^[a-z0-9][a-z0-9.-]*$'),
  name              text not null,
  parent_id         bigint references category(id),
  product_line_code text references product_line(code),
  default_kind      sku_kind,
  ontology_id       text unique,
  sort_order        int not null default 0
);
create index category_parent_idx on category(parent_id);

create table material (           -- substrates: HDHMR, MDF, BWR ply, gypsum, ...
  code        text primary key,
  name        text not null,
  family      text not null default 'board'
              check (family in ('board', 'gypsum', 'metal', 'glass', 'stone', 'fabric', 'paint', 'other')),
  ontology_id text unique
);

create table finish (             -- finish families: Laminate, PU, Acrylic, ...
  code        text primary key,
  name        text not null,
  ontology_id text unique
);

create table asset (              -- every stored file, deduplicated by content hash
  id          uuid primary key default gen_random_uuid(),
  sha256      text not null unique check (sha256 ~ '^[0-9a-f]{64}$'),
  file_name   text not null,
  mime_type   text not null,
  byte_size   bigint not null check (byte_size >= 0),
  storage_key text not null unique,     -- path under storage/ locally, S3 key later
  meta        jsonb not null default '{}',  -- GLB bounds, page count, pixel size
  created_at  timestamptz not null default now()
);

create table shade (              -- individual shades within a finish family
  code             text primary key,
  finish_code      text not null references finish(code),
  name             text not null,
  -- Approximate display colour for previews only. Not a spec: the Core Finish
  -- Sheet is not digitised yet, so real texture maps arrive via texture_asset_id.
  preview_hex      text check (preview_hex ~ '^#[0-9a-f]{6}$'),
  texture_asset_id uuid references asset(id),
  status           sku_status not null default 'current',
  ontology_id      text unique
);

create table hardware (           -- hardware brands: Blum, Hettich, Hafele, ...
  code        text primary key,
  name        text not null,
  ontology_id text unique
);

-- How SKUs fit each other across categories. A built-in oven *requires*
-- 'cutout.built-in-oven'; a tall unit *provides* it. spec_keys are the
-- dimensions compared: a provider fits when provides[k] >= requires[k].
create table interface_type (
  code        text primary key check (code ~ '^[a-z0-9][a-z0-9.-]*$'),
  name        text not null,
  description text,
  spec_keys   text[] not null default '{}'
);

-- ------------------------------------------------------------------- SKU ----

create table sku (
  id                 uuid primary key default gen_random_uuid(),
  code               text not null unique check (code ~ '^[A-Z0-9][A-Z0-9-]{2,39}$'),
  name               text not null check (length(trim(name)) > 0),
  kind               sku_kind not null,          -- fixed for the life of the SKU
  category_id        bigint not null references category(id),
  product_line_code  text references product_line(code),
  brand              text,
  family_code        text,       -- groups size/colour variants of one product
  ontology_id        text,       -- FinishedGood id in the catalogue KB (fg:...)
  status             sku_status not null default 'draft',
  current_version_id uuid,       -- the published version; FK added below
  created_by         text not null default 'system',
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  search             tsvector generated always as (
                       to_tsvector('simple', code || ' ' || name || ' ' || coalesce(brand, ''))
                     ) stored
);
create index sku_category_idx on sku(category_id);
create index sku_search_idx   on sku using gin(search);

create table sku_version (
  id             uuid primary key default gen_random_uuid(),
  sku_id         uuid not null references sku(id) on delete cascade,
  version_no     int  not null check (version_no > 0),
  label          text,                        -- upstream label, e.g. 'V3 2026'
  state          version_state not null default 'draft',
  generator_key  text check (generator_key ~ '^[a-z][A-Za-z0-9.]*@[0-9]+$'),
  mount          mount_type not null default 'floor',
  -- Nominal dimensions. For parametric SKUs these are the defaults; the
  -- parameter ranges below say how far they can move.
  width_mm       numeric(8,1) check (width_mm  > 0),
  depth_mm       numeric(8,1) check (depth_mm  > 0),
  height_mm      numeric(8,1) check (height_mm > 0),
  placement      jsonb not null default '{}',   -- {clearance_mm:{front,sides,top,back}, host, snap}
  geometry       jsonb not null default '{}',   -- model transform + scale check for fixed SKUs
  pricing_model  pricing_model,
  pricing        jsonb not null default '{}',   -- {mrp} | {rate_per_rft} | {rate_per_sqft} | {base, terms[]}
  notes          text,
  created_by     text not null default 'system',
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  submitted_at   timestamptz,
  published_at   timestamptz,
  unique (sku_id, version_no),
  check (state not in ('published', 'superseded') or published_at is not null),
  check (jsonb_typeof(placement) = 'object' and jsonb_typeof(geometry) = 'object'
         and jsonb_typeof(pricing) = 'object')
);
-- Latest version wins: exactly one live version and one open version at a time.
create unique index sku_version_one_published on sku_version(sku_id) where state = 'published';
create unique index sku_version_one_open      on sku_version(sku_id) where state in ('draft', 'in_review');

alter table sku add constraint sku_current_version_fk
  foreign key (current_version_id) references sku_version(id)
  on delete set null deferrable initially deferred;

-- ------------------------------------------------------ version children ----

create table sku_parameter (
  version_id    uuid not null references sku_version(id) on delete cascade,
  key           text not null check (key ~ '^[a-z][a-z0-9_]*$'),
  label         text not null,
  type          param_type not null,
  scope         param_scope not null default 'sku',
  unit          text,
  min_value     numeric,
  max_value     numeric,
  step          numeric check (step is null or step > 0),
  options       jsonb,            -- enum only: [{"value": "...", "label": "..."}]
  default_value jsonb not null,
  sort_order    int not null default 0,
  primary key (version_id, key),
  check (type <> 'enum' or jsonb_typeof(options) = 'array'),
  check (min_value is null or max_value is null or min_value <= max_value)
);

create table sku_material_slot (  -- a surface of the SKU that takes a finish
  version_id         uuid not null references sku_version(id) on delete cascade,
  slot_key           text not null check (slot_key ~ '^[a-z][a-z0-9_]*$'),
  label              text not null,
  substrate_code     text references material(code),
  default_shade_code text references shade(code),
  sort_order         int not null default 0,
  primary key (version_id, slot_key)
);

create table sku_slot_option (    -- what a slot may be finished in
  version_id  uuid not null,
  slot_key    text not null,
  finish_code text not null references finish(code),
  shade_code  text references shade(code),   -- null = every current shade of the finish
  foreign key (version_id, slot_key)
    references sku_material_slot(version_id, slot_key) on delete cascade,
  unique nulls not distinct (version_id, slot_key, finish_code, shade_code)
);

create table sku_hardware (
  version_id    uuid not null references sku_version(id) on delete cascade,
  hardware_code text not null references hardware(code),
  component     text not null,    -- 'hinge', 'drawer channel', 'lift-up'
  qty_rule      text,             -- '2 per shutter'
  primary key (version_id, hardware_code, component)
);

create table sku_interface (
  version_id     uuid not null references sku_version(id) on delete cascade,
  interface_code text not null references interface_type(code),
  role           interface_role not null,
  spec           jsonb not null default '{}' check (jsonb_typeof(spec) = 'object'),
  primary key (version_id, interface_code, role)
);

create table sku_version_asset (
  version_id uuid not null references sku_version(id) on delete cascade,
  role       asset_role not null,
  asset_id   uuid not null references asset(id),
  meta       jsonb not null default '{}',
  primary key (version_id, role)
);

-- -------------------------------------------------- sources and evidence ----

create table reference_doc (       -- the material a SKU was built from
  id          uuid primary key default gen_random_uuid(),
  sku_id      uuid not null references sku(id) on delete cascade,
  asset_id    uuid references asset(id),
  ref_type    reference_type not null,
  title       text not null,
  url         text,
  source_path text,                -- e.g. catalogue-docs/... .md, or the HLCatalog path
  notes       text,
  added_by    text not null default 'system',
  created_at  timestamptz not null default now(),
  check (asset_id is not null or url is not null or source_path is not null)
);
create index reference_doc_sku_idx on reference_doc(sku_id);

create table agent_run (           -- every AI (or heuristic) step, for audit and eval
  id            bigint generated always as identity primary key,
  sku_id        uuid references sku(id) on delete cascade,
  version_id    uuid references sku_version(id) on delete cascade,
  agent         agent_name not null,
  status        run_status not null default 'running',
  model         text,
  input         jsonb not null default '{}',
  output        jsonb,
  error         text,
  input_tokens  int,
  output_tokens int,
  started_at    timestamptz not null default now(),
  finished_at   timestamptz
);
create index agent_run_sku_idx on agent_run(sku_id);

-- Where each stated value came from. field_path names the value:
--   'width_mm'                              a version column
--   'param.width_mm'                        a parameter's default/range
--   'interface.cutout.built-in-oven.requires' an interface spec
--   'pricing'                               the price
-- No row = "not stated". Absence never means "not compatible".
create table field_evidence (
  id           bigint generated always as identity primary key,
  version_id   uuid not null references sku_version(id) on delete cascade,
  field_path   text not null,
  value        jsonb,
  reference_id uuid references reference_doc(id) on delete set null,
  locator      text,             -- 'p.2, Dimensions table'
  quote        text,             -- short verbatim snippet from the source
  method       evidence_method not null,
  confidence   text check (confidence in ('high', 'medium', 'low')),
  agent_run_id bigint references agent_run(id) on delete set null,
  confirmed_by text,             -- human sign-off (required for AI/heuristic values)
  confirmed_at timestamptz,
  created_at   timestamptz not null default now(),
  unique (version_id, field_path),
  check ((confirmed_by is null) = (confirmed_at is null))
);

create table review_event (
  id         bigint generated always as identity primary key,
  sku_id     uuid not null references sku(id) on delete cascade,
  version_id uuid references sku_version(id) on delete cascade,
  action     review_action not null,
  actor      text not null,
  comment    text,
  created_at timestamptz not null default now()
);
create index review_event_sku_idx on review_event(sku_id, created_at);

-- ------------------------------------------------------------- triggers -----

create function touch_updated_at() returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

create trigger sku_touch         before update on sku         for each row execute function touch_updated_at();
create trigger sku_version_touch before update on sku_version for each row execute function touch_updated_at();

create function guard_sku() returns trigger language plpgsql as $$
begin
  if new.kind <> old.kind then
    raise exception 'SKU % kind is fixed at creation (was %, got %)', old.code, old.kind, new.kind;
  end if;
  if new.code <> old.code then
    raise exception 'SKU code % cannot be changed', old.code;
  end if;
  return new;
end $$;
create trigger sku_guard before update on sku for each row execute function guard_sku();

-- Published and superseded versions are frozen. The only permitted change is
-- the state transition published -> superseded made by publish_sku_version().
create function guard_version() returns trigger language plpgsql as $$
begin
  if tg_op = 'DELETE' then
    if old.state in ('published', 'superseded') then
      raise exception 'version % of this SKU is published and cannot be deleted; discontinue the SKU instead', old.version_no;
    end if;
    return old;
  end if;
  if old.state in ('published', 'superseded') then
    if not (old.state = 'published' and new.state = 'superseded'
            and (to_jsonb(new) - array['state', 'updated_at'])
              = (to_jsonb(old) - array['state', 'updated_at'])) then
      raise exception 'version % is % and immutable; start a new version to change it', old.version_no, old.state;
    end if;
  end if;
  return new;
end $$;
create trigger sku_version_guard before update or delete on sku_version
  for each row execute function guard_version();

-- Children of a version can only change while it is a draft.
create function guard_version_child() returns trigger language plpgsql as $$
declare
  v_id    uuid := case when tg_op = 'DELETE' then old.version_id else new.version_id end;
  v_state version_state;
begin
  select state into v_state from sku_version where id = v_id;
  -- v_state is null when the parent version itself is being deleted (cascade).
  if v_state is not null and v_state <> 'draft' then
    raise exception '% of a % version cannot be changed', tg_table_name, v_state;
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;

create trigger sku_parameter_guard     before insert or update or delete on sku_parameter     for each row execute function guard_version_child();
create trigger sku_material_slot_guard before insert or update or delete on sku_material_slot for each row execute function guard_version_child();
create trigger sku_slot_option_guard   before insert or update or delete on sku_slot_option   for each row execute function guard_version_child();
create trigger sku_hardware_guard      before insert or update or delete on sku_hardware      for each row execute function guard_version_child();
create trigger sku_interface_guard     before insert or update or delete on sku_interface     for each row execute function guard_version_child();
create trigger sku_version_asset_guard before insert or update or delete on sku_version_asset for each row execute function guard_version_child();
create trigger field_evidence_guard    before insert or update or delete on field_evidence    for each row execute function guard_version_child();

-- ----------------------------------------------------------- validation -----
-- One source of truth for "is this definition publishable". The creator shows
-- these rows as its checklist; submit and publish refuse on any 'error'.

create function validate_sku_version(p_version_id uuid)
returns table (level text, code text, field text, message text)
language plpgsql stable as $$
declare
  v   sku_version%rowtype;
  s   sku%rowtype;
  dim text;
  val numeric;
  p   record;
  i   record;
  k   text;
begin
  select * into v from sku_version where id = p_version_id;
  if not found then
    return query select 'error', 'E_NOT_FOUND', null::text, 'Version not found';
    return;
  end if;
  select * into s from sku where id = v.sku_id;

  if s.status in ('discontinued', 'archived') then
    return query select 'error', 'E_SKU_STATUS', 'status',
      format('SKU is %s; reinstate it before publishing a new version', s.status);
  end if;

  if not exists (select 1 from reference_doc r where r.sku_id = s.id) then
    return query select 'error', 'E_NO_REFERENCE', 'references',
      'Attach at least one reference (drawing, spec sheet, photo or URL)';
  end if;

  -- geometry
  if s.kind in ('parametric', 'hosted') and v.generator_key is null then
    return query select 'error', 'E_GENERATOR', 'generator_key',
      format('A %s SKU needs a geometry generator', s.kind);
  end if;
  if s.kind = 'fixed' and v.generator_key is null
     and not exists (select 1 from sku_version_asset a where a.version_id = v.id and a.role = 'model') then
    return query select 'error', 'E_GEOMETRY', 'geometry',
      'A fixed SKU needs a 3D model or a proxy generator';
  end if;
  if s.kind = 'fixed'
     and not exists (select 1 from sku_version_asset a where a.version_id = v.id and a.role = 'model') then
    return query select 'warning', 'W_PROXY_ONLY', 'geometry',
      'No 3D model uploaded; the room builder will show the proxy shape';
  end if;
  if (v.geometry #>> '{model,max_mismatch_pct}')::numeric > 5 then
    return query select 'warning', 'W_MODEL_SCALE', 'geometry',
      format('Uploaded model differs from the stated dimensions by %s%%', v.geometry #>> '{model,max_mismatch_pct}');
  end if;

  -- dimensions: required for fixed and parametric, each one evidenced
  foreach dim in array array['width_mm', 'depth_mm', 'height_mm'] loop
    val := case dim when 'width_mm' then v.width_mm when 'depth_mm' then v.depth_mm else v.height_mm end;
    if val is null and s.kind in ('fixed', 'parametric') then
      return query select 'error', 'E_DIM_MISSING', dim, format('%s is not stated', replace(dim, '_mm', ''));
    elsif val is not null and not exists (
      select 1 from field_evidence e where e.version_id = v.id and e.field_path = dim) then
      return query select 'error', 'E_NO_EVIDENCE', dim,
        format('%s has no source; link it to a reference or mark it as entered manually', replace(dim, '_mm', ''));
    end if;
  end loop;

  -- AI or regex values must be confirmed by a person
  return query
    select 'error', 'E_UNCONFIRMED', e.field_path,
           format('Confirm %s against its source (%s)',
                  replace(replace(regexp_replace(e.field_path, '^(spec|param|interface)\.', ''), '_mm', ''), '_', ' '),
                  case when e.method = 'heuristic' and e.field_path = 'pricing' then 'estimated from market rates' when e.method = 'heuristic' then 'found by pattern match' else 'found by AI extraction' end)
    from field_evidence e
    where e.version_id = v.id and e.method in ('ai_extracted', 'heuristic') and e.confirmed_at is null;
  return query
    select 'error', 'E_EVIDENCE_SOURCE', e.field_path,
           format('The source for %s has been removed; cite another or enter it by hand', e.field_path)
    from field_evidence e
    where e.version_id = v.id and e.method in ('ai_extracted', 'heuristic') and e.reference_id is null;

  -- parameters: defaults must sit inside their own ranges
  for p in select * from sku_parameter where version_id = v.id loop
    if p.type = 'number' then
      if jsonb_typeof(p.default_value) <> 'number' then
        return query select 'error', 'E_PARAM_DEFAULT', 'param.' || p.key, format('%s default is not a number', p.label);
      elsif (p.min_value is not null and (p.default_value #>> '{}')::numeric < p.min_value)
         or (p.max_value is not null and (p.default_value #>> '{}')::numeric > p.max_value) then
        return query select 'error', 'E_PARAM_RANGE', 'param.' || p.key,
          format('%s default %s is outside %s to %s', p.label, p.default_value, p.min_value, p.max_value);
      end if;
    elsif p.type = 'enum' and not exists (
      select 1 from jsonb_array_elements(p.options) o where o -> 'value' = p.default_value) then
      return query select 'error', 'E_PARAM_OPTION', 'param.' || p.key,
        format('%s default is not one of its options', p.label);
    end if;
  end loop;

  -- finishes
  if s.kind = 'surface' and not exists (select 1 from sku_slot_option o where o.version_id = v.id) then
    return query select 'error', 'E_SURFACE_FINISH', 'slots', 'A surface SKU needs at least one finish option';
  end if;
  return query
    select 'error', 'E_SLOT_EMPTY', 'slot.' || m.slot_key, format('Slot "%s" has no finish options', m.label)
    from sku_material_slot m
    where m.version_id = v.id
      and not exists (select 1 from sku_slot_option o where o.version_id = m.version_id and o.slot_key = m.slot_key);
  return query
    select 'error', 'E_SLOT_DEFAULT', 'slot.' || m.slot_key,
           format('Default shade for "%s" is not one of its options', m.label)
    from sku_material_slot m
    join shade sh on sh.code = m.default_shade_code
    where m.version_id = v.id
      and not exists (
        select 1 from sku_slot_option o
        where o.version_id = m.version_id and o.slot_key = m.slot_key
          and o.finish_code = sh.finish_code and (o.shade_code is null or o.shade_code = sh.code));

  -- interfaces: every compared dimension must be stated
  for i in select si.*, it.spec_keys, it.name from sku_interface si
           join interface_type it on it.code = si.interface_code where si.version_id = v.id loop
    foreach k in array i.spec_keys loop
      if jsonb_typeof(i.spec -> k) is distinct from 'number' then
        return query select 'error', 'E_INTERFACE_SPEC', 'interface.' || i.interface_code,
          format('%s (%s) has no %s stated', i.name, case i.role when 'requires' then 'needed' else 'provided' end,
                 case k when 'w_mm' then 'width' when 'h_mm' then 'height' when 'd_mm' then 'depth' else k end);
      end if;
    end loop;
  end loop;

  -- pricing
  if v.pricing_model is null then
    return query select 'error', 'E_PRICING', 'pricing', 'No pricing model';
  elsif (v.pricing_model = 'fixed'      and coalesce((v.pricing ->> 'mrp')::numeric, 0) <= 0)
     or (v.pricing_model = 'per_length' and coalesce((v.pricing ->> 'rate_per_rft')::numeric, 0) <= 0)
     or (v.pricing_model = 'per_area'   and coalesce((v.pricing ->> 'rate_per_sqft')::numeric, 0) <= 0)
     or (v.pricing_model = 'composite'  and coalesce(jsonb_array_length(v.pricing -> 'terms'), 0) = 0) then
    return query select 'error', 'E_PRICING', 'pricing', format('%s pricing is missing its rate', v.pricing_model);
  end if;

  if not exists (select 1 from sku_version_asset a where a.version_id = v.id and a.role = 'thumbnail') then
    return query select 'warning', 'W_NO_THUMBNAIL', 'thumbnail', 'No thumbnail captured yet';
  end if;
end $$;

-- --------------------------------------------------------- workflow ---------

create function submit_sku_version(p_version_id uuid, p_actor text, p_comment text default null)
returns void language plpgsql as $$
declare
  v        sku_version%rowtype;
  problems text;
begin
  select * into v from sku_version where id = p_version_id for update;
  if v.state <> 'draft' then
    raise exception 'only a draft can be submitted (this version is %)', v.state;
  end if;
  select string_agg(message, '; ') into problems
    from validate_sku_version(p_version_id) where level = 'error';
  if problems is not null then
    raise exception 'cannot submit: %', problems;
  end if;
  update sku_version set state = 'in_review', submitted_at = now() where id = p_version_id;
  insert into review_event (sku_id, version_id, action, actor, comment)
    values (v.sku_id, v.id, 'submitted', p_actor, p_comment);
end $$;

create function reject_sku_version(p_version_id uuid, p_actor text, p_comment text)
returns void language plpgsql as $$
declare
  v sku_version%rowtype;
begin
  select * into v from sku_version where id = p_version_id for update;
  if v.state <> 'in_review' then
    raise exception 'only a version in review can be sent back (this version is %)', v.state;
  end if;
  if coalesce(trim(p_comment), '') = '' then
    raise exception 'say what needs to change when sending a version back';
  end if;
  update sku_version set state = 'draft', submitted_at = null where id = p_version_id;
  insert into review_event (sku_id, version_id, action, actor, comment)
    values (v.sku_id, v.id, 'rejected', p_actor, p_comment);
end $$;

-- Publishing supersedes the previous live version and makes this SKU current.
create function publish_sku_version(p_version_id uuid, p_actor text, p_comment text default null)
returns void language plpgsql as $$
declare
  v        sku_version%rowtype;
  prev_id  uuid;
  problems text;
begin
  select * into v from sku_version where id = p_version_id for update;
  if v.state <> 'in_review' then
    raise exception 'only a version in review can be published (this version is %)', v.state;
  end if;
  select string_agg(message, '; ') into problems
    from validate_sku_version(p_version_id) where level = 'error';
  if problems is not null then
    raise exception 'cannot publish: %', problems;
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

-- Clone the live version into a new draft (the only way to change a published SKU).
create function start_new_version(p_sku_id uuid, p_actor text)
returns uuid language plpgsql as $$
declare
  src    sku_version%rowtype;
  new_id uuid;
begin
  if exists (select 1 from sku_version where sku_id = p_sku_id and state in ('draft', 'in_review')) then
    raise exception 'this SKU already has an open version';
  end if;
  select * into src from sku_version where sku_id = p_sku_id and state = 'published';
  if not found then
    raise exception 'no published version to start from';
  end if;

  insert into sku_version (sku_id, version_no, label, generator_key, mount, width_mm, depth_mm,
                           height_mm, placement, geometry, pricing_model, pricing, notes, created_by)
  select sku_id, (select max(version_no) + 1 from sku_version where sku_id = p_sku_id), label,
         generator_key, mount, width_mm, depth_mm, height_mm, placement, geometry,
         pricing_model, pricing, notes, p_actor
    from sku_version where id = src.id
  returning id into new_id;

  insert into sku_parameter (version_id, key, label, type, scope, unit, min_value, max_value, step, options, default_value, sort_order)
    select new_id, key, label, type, scope, unit, min_value, max_value, step, options, default_value, sort_order
      from sku_parameter where version_id = src.id;
  insert into sku_material_slot (version_id, slot_key, label, substrate_code, default_shade_code, sort_order)
    select new_id, slot_key, label, substrate_code, default_shade_code, sort_order
      from sku_material_slot where version_id = src.id;
  insert into sku_slot_option (version_id, slot_key, finish_code, shade_code)
    select new_id, slot_key, finish_code, shade_code from sku_slot_option where version_id = src.id;
  insert into sku_hardware (version_id, hardware_code, component, qty_rule)
    select new_id, hardware_code, component, qty_rule from sku_hardware where version_id = src.id;
  insert into sku_interface (version_id, interface_code, role, spec)
    select new_id, interface_code, role, spec from sku_interface where version_id = src.id;
  insert into sku_version_asset (version_id, role, asset_id, meta)
    select new_id, role, asset_id, meta from sku_version_asset where version_id = src.id;
  insert into field_evidence (version_id, field_path, value, reference_id, locator, quote, method,
                              confidence, agent_run_id, confirmed_by, confirmed_at)
    select new_id, field_path, value, reference_id, locator, quote, method,
           confidence, agent_run_id, confirmed_by, confirmed_at
      from field_evidence where version_id = src.id;

  insert into review_event (sku_id, version_id, action, actor, comment)
    values (p_sku_id, new_id, 'new_version', p_actor, format('started from v%s', src.version_no));
  return new_id;
end $$;

create function set_sku_discontinued(p_sku_id uuid, p_discontinued boolean, p_actor text, p_comment text default null)
returns void language plpgsql as $$
begin
  update sku set status = case when p_discontinued then 'discontinued'::sku_status
                               when current_version_id is not null then 'current'::sku_status
                               else 'draft'::sku_status end
   where id = p_sku_id;
  insert into review_event (sku_id, action, actor, comment)
    values (p_sku_id, case when p_discontinued then 'discontinued'::review_action else 'reinstated'::review_action end,
            p_actor, p_comment);
end $$;

-- ---------------------------------------------------------------- views -----

-- What a room builder / configurator reads. Current SKUs only, live version only.
create view v_catalogue as
select s.id as sku_id, s.code, s.name, s.kind, c.code as category_code, c.name as category_name,
       s.product_line_code, s.brand, s.family_code, s.ontology_id,
       v.id as version_id, v.version_no, v.label as version_label, v.published_at,
       v.generator_key, v.mount, v.width_mm, v.depth_mm, v.height_mm,
       v.placement, v.geometry, v.pricing_model, v.pricing,
       coalesce((select jsonb_agg(to_jsonb(p) - 'version_id' order by p.sort_order, p.key)
                   from sku_parameter p where p.version_id = v.id), '[]') as parameters,
       coalesce((select jsonb_agg(jsonb_build_object(
                   'slot_key', m.slot_key, 'label', m.label, 'substrate', m.substrate_code,
                   'default_shade', m.default_shade_code,
                   'options', (select coalesce(jsonb_agg(jsonb_build_object('finish', o.finish_code, 'shade', o.shade_code)), '[]')
                                 from sku_slot_option o where o.version_id = m.version_id and o.slot_key = m.slot_key))
                   order by m.sort_order)
                   from sku_material_slot m where m.version_id = v.id), '[]') as slots,
       coalesce((select jsonb_agg(to_jsonb(h) - 'version_id') from sku_hardware h where h.version_id = v.id), '[]') as hardware,
       coalesce((select jsonb_agg(to_jsonb(i) - 'version_id') from sku_interface i where i.version_id = v.id), '[]') as interfaces,
       coalesce((select jsonb_object_agg(a.role, jsonb_build_object('asset_id', a.asset_id, 'storage_key', f.storage_key))
                   from sku_version_asset a join asset f on f.id = a.asset_id where a.version_id = v.id), '{}') as assets
from sku s
join sku_version v on v.id = s.current_version_id and v.state = 'published'
join category c on c.id = s.category_id
where s.status = 'current';

-- The creator's library list: every SKU with its newest version.
create view v_sku_library as
select s.id, s.code, s.name, s.kind, s.status, s.brand, s.updated_at,
       c.code as category_code, c.name as category_name,
       lv.id as latest_version_id, lv.version_no as latest_version_no, lv.state as latest_state,
       s.current_version_id,
       (select f.storage_key from sku_version_asset a join asset f on f.id = a.asset_id
         where a.version_id = lv.id and a.role = 'thumbnail') as thumbnail_key,
       (select count(*) from reference_doc r where r.sku_id = s.id) as reference_count
from sku s
join category c on c.id = s.category_id
left join lateral (
  select * from sku_version v where v.sku_id = s.id order by v.version_no desc limit 1
) lv on true;

-- Cross-SKU fit: which providers satisfy which requirements, dimension by dimension.
create view v_interface_match as
select r.version_id as requirer_version_id,
       p.version_id as provider_version_id,
       r.interface_code,
       coalesce(bool_and((p.spec ->> k)::numeric >= (r.spec ->> k)::numeric), true) as fits,
       jsonb_object_agg(k, jsonb_build_object('required', r.spec -> k, 'provided', p.spec -> k))
         filter (where k is not null) as detail
from sku_interface r
join sku_interface p on p.interface_code = r.interface_code and p.role = 'provides' and p.version_id <> r.version_id
join interface_type it on it.code = r.interface_code
left join lateral unnest(it.spec_keys) as u(k) on true
where r.role = 'requires'
group by r.version_id, p.version_id, r.interface_code;

-- Chat-based creation: a catalogue manager drops photos or drawings, says what
-- the item is, and Claude builds the draft SKU through tools.

alter type agent_name add value if not exists 'creator';

create table creator_session (
  id         uuid primary key default gen_random_uuid(),
  sku_id     uuid references sku(id) on delete set null,
  actor      text not null,
  title      text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index creator_session_sku_idx on creator_session(sku_id, updated_at desc);
create trigger creator_session_touch before update on creator_session for each row execute function touch_updated_at();

-- Files dropped into a chat. Before the SKU exists they wait here; create_sku
-- turns them into references in upload order, so their R-labels never change.
create table creator_attachment (
  session_id   uuid not null references creator_session(id) on delete cascade,
  asset_id     uuid not null references asset(id),
  seq          int  not null,
  reference_id uuid references reference_doc(id) on delete set null,
  prompted_at  timestamptz,           -- when it was sent to Claude in a message
  created_at   timestamptz not null default now(),
  primary key (session_id, asset_id),
  unique (session_id, seq)
);

-- The conversation. Append-only: Claude's thinking blocks are only valid in an
-- unedited history. content is what goes back to the model; user prompts hold
-- {type:'attachment'} placeholders that expand to image/document blocks on send.
create table creator_message (
  id           bigint generated always as identity primary key,
  session_id   uuid not null references creator_session(id) on delete cascade,
  seq          int  not null,
  role         text not null check (role in ('user', 'assistant')),
  kind         text not null check (kind in ('prompt', 'reply', 'tool_results')),
  content      jsonb not null check (jsonb_typeof(content) = 'array'),
  display      jsonb,                 -- what the chat UI shows for this row
  agent_run_id bigint references agent_run(id) on delete set null,
  created_at   timestamptz not null default now(),
  unique (session_id, seq)
);

create function guard_creator_message() returns trigger language plpgsql as $$
begin
  raise exception 'chat history is append-only';
end $$;
-- pg_trigger_depth() > 0 lets a session delete cascade through.
create trigger creator_message_append_only before update or delete on creator_message
  for each row when (pg_trigger_depth() = 0) execute function guard_creator_message();

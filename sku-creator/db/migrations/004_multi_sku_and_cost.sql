-- A chat can create several SKUs, one after another; creator_session.sku_id
-- stays as the one currently being worked on. Each turn records its cost.

create table if not exists creator_session_sku (
  session_id uuid not null references creator_session(id) on delete cascade,
  sku_id     uuid not null references sku(id) on delete cascade,
  seq        int  not null,
  created_at timestamptz not null default now(),
  primary key (session_id, sku_id)
);

insert into creator_session_sku (session_id, sku_id, seq, created_at)
select id, sku_id, 1, created_at from creator_session where sku_id is not null
on conflict do nothing;

-- USD at list price for the model that answered, uncached + cache writes + cache reads + output
alter table agent_run add column if not exists cost_usd numeric(10,4);

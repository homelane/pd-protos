-- Chat log: link every Claude turn to its chat, so each chat's history,
-- outcome and token use can be listed and audited.

alter table agent_run add column if not exists creator_session_id uuid references creator_session(id) on delete set null;

update agent_run r set creator_session_id = s.id
  from creator_session s
 where r.agent = 'creator' and r.creator_session_id is null and s.id::text = r.input ->> 'session_id';

create index if not exists agent_run_session_idx on agent_run(creator_session_id, started_at);

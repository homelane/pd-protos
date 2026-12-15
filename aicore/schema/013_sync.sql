-- AICore 013: keeping up with Homebook as it happens (16 Oct 2026). npm run sync catches up from Homebook's live feed
-- and re-reads only the homes whose events changed; npm run watch stays on Homebook's push stream and syncs as events land.

create table sync_state (
  source      text primary key references source_system(id),
  last_seq    bigint,                              -- the last Homebook event (its order of arrival) AICore has
  last_at     timestamptz,                         -- when AICore last caught up
  events      integer,                             -- Homebook's events at that moment
  note        text
);
comment on table sync_state is 'How far AICore has caught up with a live source: Homebook''s last event seq it holds, and when.';

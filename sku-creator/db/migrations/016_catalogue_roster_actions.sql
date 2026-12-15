-- The asks the catalogue raised on Roster homes: a home designed with a SKU that is now discontinued gets an
-- action for its designer (Roster's action.raised), closed (action.closed) once the design no longer uses it.
-- Kept per ledger, so a throwaway test ledger never mixes with the shared sandbox.
create table if not exists catalogue_roster_action (
  ledger     text not null,
  roster_id  text not null,
  action_id  text not null,      -- CAT-<code>-r<release it was retired in>
  code       text not null,
  title      text not null,
  raised_at  timestamptz not null default now(),
  closed_at  timestamptz,
  primary key (ledger, roster_id, action_id)
);

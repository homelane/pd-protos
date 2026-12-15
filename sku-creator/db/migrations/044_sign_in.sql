-- Sign-in (PD's list, 20 Oct 2026: real identity and separation of duties once there are other users). A person signs
-- in with their name and a passphrase; while signed in, every change is recorded as them, so the Category team, the price
-- owners and maker-checker hold for who actually acted. Sign-in is off until someone sets a passphrase: until then the
-- name typed in the header is used, as before. Local scripts act with the server's service token.
create table if not exists person (
  name            text primary key,
  passphrase_hash text,
  set_by          text,
  created_at      timestamptz not null default now(),
  last_sign_in    timestamptz
);
create unique index if not exists person_lower_idx on person (lower(name));

create table if not exists auth_session (
  token      text primary key,
  name       text not null references person(name) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);

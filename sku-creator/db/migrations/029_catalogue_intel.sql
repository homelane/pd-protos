-- Catalogue intelligence (17 Oct 2026, asked for by PD: "an intelligence layer inside the creator ... what kind of
-- modules we should be looking at based on where the business is going, where the value is, what a customer is
-- looking for"). The Next page works its suggestions out afresh from the sources each time; two things are kept:
--
-- catalogue_ask: something a designer or a customer looked for that the catalogue could not give them, as the app
-- that saw it reported it (SpaceCraft's Add panel search, the design agent, the website widget). The text only: no
-- customer name, phone or home ID.
-- catalogue_call: a person's call on a suggestion (doing it, not now, done), with a note; the suggestion's ID is
-- stable (it names what it is about), so the call stays with it as the numbers move. Recorded only when someone
-- makes it on the page.

create table if not exists catalogue_ask (
  id         bigserial primary key,
  app        text not null check (app ~ '^[a-z0-9][a-z0-9-]{1,30}$'),   -- spacecraft-v3, spacecraft-v4, spacecraft-v5, website
  kind       text not null default 'search' check (kind in ('search', 'request', 'cut')),
  text       text not null check (length(text) between 1 and 200),
  room       text check (length(room) <= 40),
  found      int not null default 0,                                 -- how many results the search did find (0: nothing)
  at         timestamptz not null default now()
);
create index if not exists catalogue_ask_at_idx on catalogue_ask (at desc);

create table if not exists catalogue_call (
  opportunity text primary key check (length(opportunity) between 3 and 120),
  call        text not null check (call in ('doing', 'not_now', 'done')),
  note        text check (length(note) <= 600),
  by_name     text not null,
  at          timestamptz not null default now()
);

-- how much each Townhall theme counts (catalogues/direction-townhalls-2026.json): 0 to 3, 1 when unset
create table if not exists catalogue_theme_weight (
  theme   text primary key check (theme ~ '^[a-z0-9][a-z0-9-]{1,40}$'),
  weight  numeric(3,1) not null check (weight between 0 and 3),
  by_name text not null,
  at      timestamptz not null default now()
);

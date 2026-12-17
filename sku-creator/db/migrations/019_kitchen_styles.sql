-- Kitchen styles: which shade goes where in a kitchen (base, wall, loft and tall units, open shelves and accents,
-- the counter), with its handles and backsplash, each citing the HomeLane design it is taken from
-- (packages/core/src/kitchenStyles.ts). A style is proposed until a Category checker approves it (maker-checker as
-- for versions: a checker who worked on it needs self_approve); approved styles go to SpaceCraft with the catalogue.
-- Shades the Core Finish Sheet hasn't coded yet (colours read off homelane.com designs) say so in shade.source.

alter table shade add column if not exists source text;
alter table shade add column if not exists source_url text;

create table if not exists kitchen_style (
  code          text primary key check (code ~ '^[a-z0-9][a-z0-9-]{1,59}$'),
  name          text not null check (length(trim(name)) > 0),
  description   text not null default '',
  base_shade    text not null references shade(code),
  wall_shade    text not null references shade(code),
  loft_shade    text references shade(code),           -- null: as the wall units
  tall_shade    text references shade(code),           -- null: as the base units
  accent_shade  text references shade(code),           -- open shelves, a contrast drawer bank
  counter_shade text references shade(code),
  handles       text not null default 'handleless' check (handles in ('handleless', 'profile', 'handles')),
  backsplash    text,
  open_shelves  boolean not null default false,
  glass_shelves boolean not null default false,
  moods         text[] not null default '{}',
  source_title  text not null,
  source_url    text not null,
  source_ref    text,
  status        text not null default 'proposed' check (status in ('proposed', 'approved', 'retired')),
  created_by    text not null,
  edited_by     text[] not null default '{}',
  approved_by   text,
  approved_at   timestamptz,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

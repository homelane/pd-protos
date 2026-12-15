-- AICore 004: the brief. What a customer said, kept per capture (each meeting, website session, designer or agent
-- edit, sample), never merged away; and one current brief per customer, worked out from the captures, that says for
-- every field which capture it came from. Customers describe how they live and say yes or no to photos: style picks are
-- the photos they said yes to, never a material chosen by name.

create table brief_capture (
  id            text primary key,                -- 'brief:<customer>:<source>:<ref>'
  customer_id   text not null references customer(id),
  home_id       text references home(id),
  captured_by   text not null check (captured_by in ('sample','recorder','website','designer','agent','homebook')),
  captured_at   timestamptz,                     -- when it was said (the ledger event's time; a sample's file date)
  meeting_ref   text,                            -- the Homebook event of the meeting it came from, when there is one
  budget_inr    bigint,                          -- what the customer pays, as a number
  budget_said   text,                            -- the budget in their words ("about ₹15 lakh, the kitchen protected")
  household     text,
  move_in       date,
  keys_date     date,
  situation     text,                            -- first-home, rent-out, renovate…
  grade         text,                            -- a starting grade the brief sets: economy, standard, premium, luxe
  finish        text,                            -- the finish the units no style paints take: oak, walnut, sage, blue, graphite (never white)
  counter       text,                            -- granite, quartz
  style_words   jsonb not null default '[]',     -- how they describe the look: warm, matte, light, one fun colour…
  must_haves    jsonb not null default '[]',
  avoid         jsonb not null default '[]',
  wants         jsonb not null default '[]',     -- loose pieces asked for, by catalogue id
  liked         jsonb not null default '[]',     -- photos they said yes to, as said
  maybe         jsonb not null default '[]',
  disliked      jsonb not null default '[]',
  decor         jsonb,                           -- services accepted: wallpaper, false ceiling, lighting, painting, by room
  decor_recommend jsonb,
  persona_mix   jsonb,                           -- {visionary, analyst, saver, sprinter} weights
  sections      jsonb,                           -- the written brief: Lifestyle, Budget, Style, Materials, Modular, Services, Loose, Appliances, NonNegotiables
  narrative     jsonb,                           -- purpose (head, lead, points) and the reveal's lines
  scope         jsonb,                           -- what the customer keeps out of HomeLane's scope
  readiness     jsonb,                           -- website readiness answers
  src_system text not null, src_ref text, src_hash text, run_id bigint, raw jsonb
);
create index brief_capture_customer on brief_capture (customer_id, captured_at);
comment on table brief_capture is 'One capture of a customer''s brief, from one source at one time: a SpaceCraft sample, a recorded meeting, the website, a designer or the design agent. Written once.';
comment on column brief_capture.captured_by is 'sample: SpaceCraft data/personas.js; recorder: a meeting heard by the Recorder; website: the site''s assistant or estimate; designer/agent: SpaceCraft v3 or v4; homebook: the order itself (order value, scope).';

create table brief_style_pick (
  capture_id    text not null references brief_capture(id) on delete cascade,
  place         text not null check (place in ('kitchen','wardrobe','tv')),
  room_label    text not null default '*',       -- '*' = every room of that kind; else a room's label (Bedroom-3, Guest Bedroom)
  style_id      text not null,                   -- style.id, e.g. ks_green_meadow
  verdict       text not null default 'picked' check (verdict in ('picked','liked','maybe','disliked')),
  src_system text not null, run_id bigint,
  primary key (capture_id, place, room_label, style_id)
);
comment on table brief_style_pick is 'The kitchen, wardrobe and TV-wall styles a capture names: the photos the customer said yes to (picked) or no to.';

create table brief (
  id            text primary key,                -- 'brief:<customer>'
  customer_id   text not null unique references customer(id),
  home_id       text references home(id),
  budget_inr bigint, budget_said text, household text, move_in date, keys_date date, situation text,
  grade text, finish text, counter text,
  style_words jsonb, must_haves jsonb, avoid jsonb, wants jsonb, liked jsonb, disliked jsonb,
  decor jsonb, persona_mix jsonb, sections jsonb, narrative jsonb, scope jsonb,
  styles        jsonb,                           -- the styles to design with: {kitchen, wardrobe:{'*'|room: id}, tv:{…}}, white ones left out
  provenance    jsonb not null,                  -- for every field above, the capture it came from: {"budget_inr": "brief:…", "styles.kitchen": "brief:…"}
  captures      integer not null,
  updated_at    timestamptz,                     -- the latest capture's time
  src_system text not null, src_ref text, src_hash text, run_id bigint
);
comment on table brief is 'The current brief for a customer: for each field the latest capture that says it (a meeting beats a sample), white styles never taken (PD, 15 Oct 2026). provenance names the capture behind every field.';

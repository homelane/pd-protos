-- Catalogue control (17 Oct 2026): switching off anything the catalogue is made of or offers. An input (a board, a
-- surface finish, a shade, a hinge, a handle, a profile) or an output (a SKU) has three states:
--   live          offered and made;
--   closed_new    closed to new designs: no longer offered, still made for the projects and designs that have it;
--   discontinued  gone: only once no project between booking and installation uses it.
-- Anyone may propose a switch (Claude too, from the page's chat, recorded as via 'agent'); someone on the Category
-- team makes it, and the impact is checked again then. A SKU discontinued here is discontinued as before
-- (set_sku_discontinued); a shade's status follows; other inputs keep their state here only.

create table if not exists catalogue_switch (
  id           bigserial primary key,
  ref          text not null check (ref ~ '^(sku|board|finish|shade|edge|hardware|profile|glass|brand):[A-Za-z0-9._-]+$'),
  label        text not null,
  state        text not null check (state in ('live', 'closed_new', 'discontinued')),
  reason       text,
  -- the impact check when it was proposed, and again when it was made (what it touched, from which usage source)
  impact       jsonb not null default '{}',
  proposed_by  text not null,
  proposed_at  timestamptz not null default now(),
  via          text not null default 'page' check (via in ('page', 'agent')),
  status       text not null default 'proposed' check (status in ('proposed', 'made', 'declined', 'withdrawn')),
  decided_by   text,
  decided_at   timestamptz,
  note         text
);
create index if not exists catalogue_switch_ref_idx on catalogue_switch (ref, status, decided_at desc);

-- Site work and concepts.
-- Site work (kind 'site', in the Valence line): built on site by our partners (false ceilings, wall panelling,
-- mandirs, partitions), to the room or wall it goes in, priced per job.
-- Concepts (origin 'concept'): items made from an outside photo, so designs can show things the catalogue doesn't
-- make yet. They are not HomeLane catalogue products; their size and price still come from a link or the person.
-- The new kind is used from the next migration on (a new enum value can't be used in the transaction that adds it).

alter type sku_kind add value if not exists 'site';
alter table sku add column if not exists origin text not null default 'catalogue' check (origin in ('catalogue', 'concept'));

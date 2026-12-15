-- Wardrobe styles beside kitchen styles (packages/core/src/kitchenStyles.ts): a style is for a room. A wardrobe
-- style uses base_shade for its shutters and wall_shade for its second colour (laid out by pattern), and adds
-- insert panels (mirror, glass) and the profile; doors, like handles, only record what its photo shows.

alter table kitchen_style add column if not exists room text not null default 'kitchen' check (room in ('kitchen', 'wardrobe'));
alter table kitchen_style alter column wall_shade drop not null;
alter table kitchen_style add column if not exists insert_shade text references shade(code);
alter table kitchen_style add column if not exists profile_shade text references shade(code);
alter table kitchen_style add column if not exists pattern text not null default 'plain'
  check (pattern in ('plain', 'outer', 'band', 'split', 'blocks', 'frame'));
alter table kitchen_style add column if not exists doors text check (doors in ('sliding', 'hinged', 'open'));

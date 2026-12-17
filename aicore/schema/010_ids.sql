-- AICore 010: SpaceCraft names its units and rooms, and says which catalogue release a design is priced on
-- (16 Oct 2026). Designs saved before then have neither: units keep their per-version seq, rooms their idx.

alter table design_unit add column uid text;
comment on column design_unit.uid is 'SpaceCraft''s own id for the unit (u-…), kept through saves, undo and options: the same unit in another version or option of the design has the same uid. Null for designs saved before 16 Oct 2026.';
create index design_unit_uid on design_unit (uid);

alter table design_room add column rid text;
comment on column design_room.rid is 'SpaceCraft''s own id for the room (r-…), kept through saves. Null before 16 Oct 2026.';
alter table plan_room add column rid text;
comment on column plan_room.rid is 'SpaceCraft''s own id for the room (r-…), when the plan library kept it.';

alter table design_version add column release_no integer;
comment on column design_version.release_no is 'The catalogue release the app priced this version on, when it said (SpaceCraft saves and locks from 16 Oct 2026; Homebook sends a catalogueVersion text in catalogue). A later release reprices it: compare engine_price.';

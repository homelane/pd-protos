-- Release numbers people read: 1, 2, 3 ... with no gaps (a serial id can skip after a restart).
alter table catalogue_release add column if not exists no int;
update catalogue_release r set no = n.rn from (select id, row_number() over (order by id) as rn from catalogue_release) n where n.id = r.id and r.no is null;
create unique index if not exists catalogue_release_no_idx on catalogue_release (no);

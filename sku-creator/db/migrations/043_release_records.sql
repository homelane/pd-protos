-- Release change records and rollback (PD's list, 20 Oct 2026): every release says why it went out, and a release can be
-- rolled back. A rollback is a new release that sends an earlier one's SKUs at the versions it sent (rollback_of: that
-- release's number); a SKU it didn't have stays off the canvas, and one discontinued since stays retired.
alter table catalogue_release add column if not exists reason text;
alter table catalogue_release add column if not exists rollback_of int;

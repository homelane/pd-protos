-- The catalogue lists ask each version's last review events (who sent it, whether it was sent back, who approved it):
-- by version, which had no index, so every lookup read the whole event log (20 Oct 2026: the list took about 2.5 s).
create index if not exists review_event_version_idx on review_event (version_id, action, created_at desc);

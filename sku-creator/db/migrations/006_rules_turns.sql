-- Turns the rules engine answers without calling a model are stored as a
-- 'note' (role user, so the model reads it as context in later turns).
alter table creator_message drop constraint if exists creator_message_kind_check;
alter table creator_message add constraint creator_message_kind_check check (kind in ('prompt', 'reply', 'tool_results', 'note'));

-- A maker takes back a version waiting for Category check to change it (the chat does when asked to change a SKU it
-- sent): only who sent it, only while it waits.
create or replace function recall_sku_version(p_version_id uuid, p_actor text, p_comment text default null)
returns void language plpgsql as $$
declare
  v    sku_version%rowtype;
  sent text;
begin
  select * into v from sku_version where id = p_version_id for update;
  if v.state <> 'in_review' then
    raise exception 'only a version waiting for Category check can be taken back (this version is %)', v.state;
  end if;
  select actor into sent from review_event where version_id = v.id and action = 'submitted' order by created_at desc, id desc limit 1;
  if sent is null or lower(trim(sent)) <> lower(trim(p_actor)) then
    raise exception 'only who sent it for Category check can take it back (%)', coalesce(sent, 'nobody');
  end if;
  update sku_version set state = 'draft', submitted_at = null where id = p_version_id;
  insert into review_event (sku_id, version_id, action, actor, comment)
    values (v.sku_id, v.id, 'recalled', p_actor, coalesce(p_comment, 'Taken back to change it'));
end $$;

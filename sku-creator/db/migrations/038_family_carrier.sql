-- Which SKU carries a family's code (one code per family, 036). The SKU asked for takes the family code and its
-- family name; the one that had it goes back to the code it had before. One step, so the family code never ends up an
-- old code of the SKU that gave it up (PD, 19 Oct 2026: the family is carried by its standard, priced, most-used SKU).
create or replace function swap_family(p_carrier uuid, p_carrier_name text, p_other uuid, p_other_code text, p_other_name text, p_actor text, p_reason text)
returns void language plpgsql as $$
declare
  fam text;
begin
  select code into fam from sku where id = p_other for update;
  if fam is null then raise exception 'no such SKU'; end if;
  perform recode_sku(p_other, p_other_code, p_other_name, p_actor, p_reason);
  -- the family code was the other SKU's for a while; it is the carrier's now, not an old code of the other
  delete from sku_alias where code = fam and sku_id = p_other;
  perform recode_sku(p_carrier, fam, p_carrier_name, p_actor, p_reason);
end $$;

-- AICore 011: what each saved design costs on today's catalogue release against what it was saved at (16 Oct 2026).
-- The engine source prices every SpaceCraft design version on the release SpaceCraft runs now (engine_price); this
-- view puts that beside the saved price and says why they can differ. npm run reprice prints the moves.

create view v_reprice as
select dv.id as design_version_id, h.code as home_code, d.library, d.option_code, dv.kind,
  dv.release_no as saved_release, ep.release_no as current_release,
  dv.payable_inr as saved_payable_inr, ep.payable_inr as current_payable_inr, ep.delta_inr,
  round(100.0 * ep.delta_inr / nullif(dv.payable_inr, 0), 1) as delta_pct,
  case when dv.kind = 'locked' then 'held'
       when dv.release_no is null then 'no release saved'
       when dv.release_no <> ep.release_no then 'older release'
       else 'same release' end as basis,
  ep.undrawn
from engine_price ep
join design_version dv on dv.id = ep.design_version_id
join design d on d.id = dv.design_id
left join home h on h.id = d.home_id
where ep.release_no = (select max(release_no) from engine_price);
comment on view v_reprice is 'Each SpaceCraft design version priced on today''s catalogue release (the design engine) beside the price it was saved at. basis: held (a locked quotation keeps its price; the move is what a new quotation would cost), older release (saved on an earlier release: the move is the catalogue''s), same release (a move is the canvas''s rules or styles since), no release saved (saved before 16 Oct 2026, when SpaceCraft began recording it). delta_inr = current minus saved.';

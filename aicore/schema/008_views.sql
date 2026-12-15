-- AICore 008: views for the questions people ask across the apps. Start here; the tables are there for anything else.

create view v_design_latest as
select distinct on (dv.design_id) dv.*, d.home_id, d.library, d.option_code, d.option_name, d.is_active, d.plan_id
from design_version dv join design d on d.id = dv.design_id
order by dv.design_id, dv.saved_at desc nulls last, dv.version_no desc nulls last;
comment on view v_design_latest is 'The latest version of every design option (working, locked or sent), with its home and plan.';

create view v_quote_latest as
select distinct on (q.home_id) q.*
from quote q
order by q.home_id, q.is_used desc, q.quoted_at desc nulls last, q.version_no desc nulls last;
comment on view v_quote_latest is 'Per home, the quote the customer booked on if there is one, else the latest quote.';

create view v_unit as
select u.id, u.design_version_id, dv.kind as version_kind, dv.version_no, d.id as design_id, d.option_code, d.library, d.home_id,
       u.seq, u.unit_kind, u.code, u.sku_id, s.name as sku_name, s.grp as sku_group, u.label, u.room_label,
       u.w_mm, u.d_mm, u.h_mm, u.x_mm, u.y_mm, u.rot_deg, u.qty, u.grade, u.finish_key, u.style_id, u.style_place,
       coalesce(sh.name, case u.finish_key when 'oak' then 'Warm oak' when 'walnut' then 'Walnut wood' when 'sage' then 'Sage matte' when 'blue' then 'Celestial blue'
         when 'graphite' then 'Graphite acrylic' when 'white' then 'White laminate' when 'acrylic' then 'Ivory acrylic' when 'asis' then 'Catalogue''s own look' end) as shade_name,
       sh.hex as shade_hex, sh.surface as shade_surface,
       (u.finish_key in ('white','acrylic') or coalesce(sh.is_white, false)) as is_white,
       u.price_inr, u.made
from design_unit u
join design_version dv on dv.id = u.design_version_id
join design d on d.id = dv.design_id
left join sku s on s.id = u.sku_id
left join style_shade sh on sh.style_id = u.style_id and sh.place = u.style_place;
comment on view v_unit is 'Every unit of every design version with its SKU, room, size, grade and the shade it actually shows (a style''s shade, or the base finish).';
comment on column v_unit.is_white is 'The unit shows white: a white or ivory base finish, or a white shade of its style.';

create view v_white_audit as
select home_id, library, design_id, version_kind, version_no, room_label, shade_name, count(*)::int as units
from v_unit
where is_white or (finish_key = 'asis' and unit_kind = 'cabinet')
group by home_id, library, design_id, version_kind, version_no, room_label, shade_name;
comment on view v_white_audit is 'Units that show white, or keep the catalogue''s own look (drawn white in 2D), by design version and room: the no-white rule (PD, 15 Oct 2026) checked across every design.';

create view v_home as
select h.id, h.code, h.source, h.tenant_id, c.code as customer_code, c.kind as customer_kind, h.city, h.bhk, h.stage, h.status, h.order_value_inr, h.move_in,
       b.budget_inr as brief_budget_inr, b.finish as brief_finish, b.styles as brief_styles, b.captures as brief_captures,
       (select count(*)::int from design d where d.home_id = h.id) as designs,
       (select max(dv.saved_at) from design d join design_version dv on dv.design_id = d.id where d.home_id = h.id) as last_design_at,
       q.payable_inr as quote_payable_inr, q.status as quote_status, q.is_used as quote_used,
       (select count(*)::int from ledger_event e where e.home_id = h.id) as events
from home h
left join customer c on c.id = h.customer_id
left join brief b on b.customer_id = h.customer_id
left join v_quote_latest q on q.home_id = h.id;
comment on view v_home is 'Every home at a glance: customer, stage, the current brief''s budget, finish and styles, its designs, the latest (or booked) quote and how many Homebook events it has.';

create view v_sku_use as
select s.code, s.name, s.kind, s.grp, s.status, count(u.id)::int as units_in_latest_designs, count(distinct v.home_id)::int as homes
from sku s
left join v_unit u on u.sku_id = s.id
left join v_design_latest v on v.id = u.design_version_id
where u.id is null or v.id is not null
group by s.code, s.name, s.kind, s.grp, s.status;
comment on view v_sku_use is 'Each SKU and how often the latest version of every design uses it, across how many homes. Retired SKUs still in use show here.';

create view v_brief_sources as
select bc.customer_id, bc.id as capture_id, bc.captured_by, bc.src_system, bc.captured_at, bc.meeting_ref, bc.budget_inr, bc.finish,
       (select string_agg(p.place || ':' || p.room_label || '=' || p.style_id, ', ' order by p.place, p.room_label) from brief_style_pick p where p.capture_id = bc.id and p.verdict = 'picked') as styles
from brief_capture bc;
comment on view v_brief_sources is 'Every capture behind each customer''s brief: who captured it, when, from which meeting, and the styles it picked.';

-- Air conditioners, ceiling fans and electrical work (17 Oct 2026, asked for by PD: "add one air conditioner ... 1-2
-- ceiling fans ... some fancy lights along with wiring, pick from the HomeLane store"). Decorative lights already sit
-- under furniture.lighting; the wiring the store sells as services (an appliance point from the DB, a wall light's
-- point) is site work, done in the home by our partners.

insert into category (code, name, parent_id, product_line_code, default_kind, sort_order)
select x.code, x.name, (select id from category where code = 'appliances'), 'traded', 'fixed', x.ord
from (values ('appliances.air-conditioners', 'Air conditioners', 20), ('appliances.fans', 'Fans', 21)) as x(code, name, ord)
where not exists (select 1 from category c where c.code = x.code);

insert into category (code, name, parent_id, product_line_code, default_kind, sort_order)
select 'site-work.electrical', 'Electrical work', (select id from category where code = 'site-work'), 'services', 'site', 5
where not exists (select 1 from category where code = 'site-work.electrical');

-- Catalogue Consolidation: quote demand (PD, 27 Nov 2026). Read-only queries on Snowflake (HDW), run through the Snowflake
-- connector in a Claude session (this Mac has no warehouse login). Counts of homes only, no prices. Each result is padded
-- (REPEAT) so the connector saves it to a file; then:
--   npm run import -- --shades-hl <file 1> --shades-dc <file 2> --boards <file 3>
-- R2P quotes (PD, 28 Nov 2026: R2P projects only): homes that reached R2P (production_start) in the 12 months to 28 Nov
-- 2026; in flight = production in the last 90 days. To refresh: move the dates (a year to today; in flight = production in the last 90 days) in all three.

-- 1. HomeLane: homes per finish and shade at design finalised, and homes in production in the last 90 days. A line's
--    shutter colours and finishes are parallel comma lists, split together.
WITH l AS (SELECT main_order_customer_id c, stages s, reached_date d, shutter_colour_name col, shutter_finish_name fin FROM HDW.DATAMART.SC_PRO_CATEGORY_DATA WHERE stages = 'production_start' AND reached_date > '2025-11-28' AND reached_date <= '2026-11-28' AND shutter_colour_name IS NOT NULL AND shutter_colour_name <> ''),
x AS (SELECT l.c, l.s, l.d, TRIM(a.value::string) col, TRIM(b.value::string) fin FROM l, LATERAL FLATTEN(input => SPLIT(l.col, ',')) a, LATERAL FLATTEN(input => SPLIT(l.fin, ',')) b WHERE a.index = b.index),
g AS (SELECT fin, col, COUNT(DISTINCT c) h, COUNT(DISTINCT IFF(s = 'production_start' AND d >= '2026-08-28', c, NULL)) p FROM x GROUP BY 1, 2)
SELECT COUNT(*) n, ARRAY_AGG(ARRAY_CONSTRUCT(fin, col, h, p)) x, REPEAT('.', 90000) pad FROM g;

-- 2. DesignCafe: the same on SC_PRO_CATEGORY_DATA_DC (stage design_finalised)
WITH l AS (SELECT main_order_customer_id c, stages s, reached_date d, shutter_colour_name col, shutter_finish_name fin FROM HDW.DATAMART.SC_PRO_CATEGORY_DATA_DC WHERE stages = 'production_start' AND reached_date > '2025-11-28' AND reached_date <= '2026-11-28' AND shutter_colour_name IS NOT NULL AND shutter_colour_name <> ''),
x AS (SELECT l.c, l.s, l.d, TRIM(a.value::string) col, TRIM(b.value::string) fin FROM l, LATERAL FLATTEN(input => SPLIT(l.col, ',')) a, LATERAL FLATTEN(input => SPLIT(l.fin, ',')) b WHERE a.index = b.index),
g AS (SELECT fin, col, COUNT(DISTINCT c) h, COUNT(DISTINCT IFF(s = 'production_start' AND d >= '2026-08-28', c, NULL)) p FROM x GROUP BY 1, 2)
SELECT COUNT(*) n, ARRAY_AGG(ARRAY_CONSTRUCT(fin, col, h, p)) x, REPEAT('.', 90000) pad FROM g;

-- 3. Carcass boards (both brands), HomeLane accessories, and the homes at design finalised (the base for shares)
WITH r AS (SELECT 'HL' b, 'carcass' k, carcass_name a, carcass_colour_name z, COUNT(DISTINCT main_order_customer_id) h FROM HDW.DATAMART.SC_PRO_CATEGORY_DATA WHERE stages = 'production_start' AND reached_date > '2025-11-28' AND reached_date <= '2026-11-28' GROUP BY 1, 2, 3, 4
UNION ALL SELECT 'DC', 'carcass', carcass_name, carcass_colour_name, COUNT(DISTINCT main_order_customer_id) FROM HDW.DATAMART.SC_PRO_CATEGORY_DATA_DC WHERE stages = 'production_start' AND reached_date > '2025-11-28' AND reached_date <= '2026-11-28' GROUP BY 1, 2, 3, 4
UNION ALL SELECT 'HL', 'accessory', name, hl_sku_id, COUNT(DISTINCT main_order_customer_id) FROM HDW.DATAMART.SC_PRO_CATEGORY_DATA WHERE stages = 'production_start' AND reached_date > '2025-11-28' AND reached_date <= '2026-11-28' AND product_type = 'ACCESSORIES' GROUP BY 1, 2, 3, 4
UNION ALL SELECT 'HL', 'homes', 'production_start', '', COUNT(DISTINCT main_order_customer_id) FROM HDW.DATAMART.SC_PRO_CATEGORY_DATA WHERE stages = 'production_start' AND reached_date > '2025-11-28' AND reached_date <= '2026-11-28'
UNION ALL SELECT 'DC', 'homes', 'production_start', '', COUNT(DISTINCT main_order_customer_id) FROM HDW.DATAMART.SC_PRO_CATEGORY_DATA_DC WHERE stages = 'production_start' AND reached_date > '2025-11-28' AND reached_date <= '2026-11-28')
SELECT COUNT(*) n, ARRAY_AGG(ARRAY_CONSTRUCT(b, k, a, z, h)) x, REPEAT('.', 90000) pad FROM r;

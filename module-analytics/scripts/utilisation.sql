-- Module utilisation (PD, 26 Nov 2026: "which of these modules have been used and at what levels in the last 1 year").
-- Read-only queries on Snowflake, run through the Snowflake
-- connector in a Claude session (this Mac has no warehouse login). MODULE_ID there is Nucleus's module id
-- (cabinetsubtypes.CSubTID). Each quote is kept at each stage it reached (design_start ... handover); a module counts the
-- homes (main order customers) whose quote held it at that stage, in the window. Counts only: no prices are read out.
-- Save the connector's output files and run, per brand:
--   npm run utilisation -- --brand HomeLane --usage <file 1> --sizes <file 3> --totals '<json of 2>'
--   npm run utilisation -- --brand DesignCafe --usage <file 4> --sizes <file 6> --totals '<json of 5>'
-- A result small enough to come back inline is not saved to a file: add a padding column (REPEAT('.', 90000)) so it is.

-- HomeLane: HDW.DATAMART.SC_PRO_CATEGORY_DATA, 6 stages
-- To refresh: move both dates (a year to today) in every query.

-- 1. Homes per module at each stage, and pieces at design start and handover (one row, packed)
WITH q AS (SELECT stages s, main_order_customer_id c, TRY_TO_NUMBER(module_id) m, COALESCE(quantity, 1) qty FROM HDW.DATAMART.SC_PRO_CATEGORY_DATA WHERE reached_date >= '2025-11-26' AND reached_date < '2026-11-27' AND TRY_TO_NUMBER(module_id) IS NOT NULL),
p AS (SELECT m, COUNT(DISTINCT IFF(s='design_start',c,NULL)) a, COUNT(DISTINCT IFF(s='measurement_start',c,NULL)) b, COUNT(DISTINCT IFF(s='design_finalized',c,NULL)) d, COUNT(DISTINCT IFF(s='production_start',c,NULL)) e, COUNT(DISTINCT IFF(s='delivery_of_material',c,NULL)) f, COUNT(DISTINCT IFF(s='handover',c,NULL)) g, ROUND(SUM(IFF(s='design_start',qty,0))) ua, ROUND(SUM(IFF(s='handover',qty,0))) ug FROM q GROUP BY m)
SELECT COUNT(*) n, LISTAGG(m||','||a||','||b||','||d||','||e||','||f||','||g||','||ua||','||ug, ';') WITHIN GROUP (ORDER BY m) x FROM p;

-- 2. Homes at each stage with any module (the base for shares)
SELECT stages, COUNT(DISTINCT main_order_customer_id) homes, COUNT(DISTINCT TRY_TO_NUMBER(module_id)) modules, MIN(reached_date)::date mn, MAX(reached_date)::date mx FROM HDW.DATAMART.SC_PRO_CATEGORY_DATA WHERE reached_date >= '2025-11-26' AND reached_date < '2026-11-27' AND TRY_TO_NUMBER(module_id) IS NOT NULL GROUP BY 1;

-- 3. Each module's three most quoted sizes at design finalised (W X D X H as quoted)
WITH q AS (SELECT TRY_TO_NUMBER(module_id) m, REPLACE(dimension, ' ', '') dim, COUNT(*) n FROM HDW.DATAMART.SC_PRO_CATEGORY_DATA WHERE stages = 'design_finalized' AND reached_date >= '2025-11-26' AND reached_date < '2026-11-27' AND TRY_TO_NUMBER(module_id) IS NOT NULL AND dimension IS NOT NULL GROUP BY 1, 2 QUALIFY ROW_NUMBER() OVER (PARTITION BY m ORDER BY n DESC, dim) <= 3)
SELECT COUNT(*) n, LISTAGG(m||'='||dim||'='||n, ';') WITHIN GROUP (ORDER BY m, n DESC) x FROM q;

-- DesignCafe: HDW.DATAMART.SC_PRO_CATEGORY_DATA_DC, 3 stages (order_booking, design_finalised, production_start)
-- 4. Homes per module at each stage, and pieces at order booking and production
WITH q AS (SELECT stages s, main_order_customer_id c, TRY_TO_NUMBER(module_id) m, COALESCE(quantity, 1) qty FROM HDW.DATAMART.SC_PRO_CATEGORY_DATA_DC WHERE reached_date >= '2025-11-26' AND reached_date < '2026-11-27' AND TRY_TO_NUMBER(module_id) IS NOT NULL),
p AS (SELECT m, COUNT(DISTINCT IFF(s='order_booking',c,NULL)) a, COUNT(DISTINCT IFF(s='design_finalised',c,NULL)) b, COUNT(DISTINCT IFF(s='production_start',c,NULL)) d, ROUND(SUM(IFF(s='order_booking',qty,0))) ua, ROUND(SUM(IFF(s='production_start',qty,0))) ug FROM q GROUP BY m)
SELECT COUNT(*) n, LISTAGG(m||','||a||','||b||','||d||','||ua||','||ug, ';') WITHIN GROUP (ORDER BY m) x, REPEAT('.', 90000) pad FROM p;

-- 5. Homes at each stage with any module
SELECT stages, COUNT(DISTINCT main_order_customer_id) homes, COUNT(DISTINCT TRY_TO_NUMBER(module_id)) modules FROM HDW.DATAMART.SC_PRO_CATEGORY_DATA_DC WHERE reached_date >= '2025-11-26' AND reached_date < '2026-11-27' AND TRY_TO_NUMBER(module_id) IS NOT NULL GROUP BY 1;

-- 6. Each module's three most quoted sizes at design finalised
WITH q AS (SELECT TRY_TO_NUMBER(module_id) m, REPLACE(dimension, ' ', '') dim, COUNT(*) n FROM HDW.DATAMART.SC_PRO_CATEGORY_DATA_DC WHERE stages = 'design_finalised' AND reached_date >= '2025-11-26' AND reached_date < '2026-11-27' AND TRY_TO_NUMBER(module_id) IS NOT NULL AND dimension IS NOT NULL GROUP BY 1, 2 QUALIFY ROW_NUMBER() OVER (PARTITION BY m ORDER BY n DESC, dim) <= 3)
SELECT COUNT(*) n, LISTAGG(m||'='||dim||'='||n, ';') WITHIN GROUP (ORDER BY m, n DESC) x, REPEAT('.', 60000) pad FROM q;

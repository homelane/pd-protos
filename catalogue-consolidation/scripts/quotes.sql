-- Project Atom (Catalogue Consolidation): the year's quotes (PD, 28 Nov 2026: "put the data and distribution of the quotes
-- of the last 1 year": quotes on each side, how many booked, how many R2P, and what the quotes were made of). SpaceCraft
-- Pro quote tables, both brands. Booked = the home reached design start, which follows its booking payment. The quote read
-- for each home that reached R2P is its R2P quote (PD, 28 Nov 2026: R2P quotes only). Counts and
-- amounts only, no customer data. Save the results into .data/modules-use/quotes.json (as the 28 Nov run did).

-- 1. The funnel, every quote of the year, and the R2P quotes by room category and line type
WITH qs AS (SELECT 'HL' br, sc_quote_id, customer_id, stage, TRY_TO_DATE(LEFT(reached_date::string,10)) d FROM HDW.DATAMART.SCPRO_SKU_QUOTES_2 UNION ALL SELECT 'DC', sc_quote_id, customer_id, stage, TRY_TO_DATE(LEFT(reached_date::string,10)) FROM HDW.DATAMART.SCPRO_SKU_QUOTES_DC),
w AS (SELECT * FROM qs WHERE d > '2025-11-28' AND d <= '2026-11-28'),
funnel AS (SELECT br, stage, COUNT(*) quotes, COUNT(DISTINCT customer_id) homes FROM w GROUP BY 1, 2),
allq AS (SELECT br, COUNT(DISTINCT sc_quote_id) quotes, COUNT(DISTINCT customer_id) homes FROM w GROUP BY 1),
r2p AS (SELECT br, customer_id, MAX(d) r2p FROM qs WHERE stage='production_start' AND d > '2025-11-28' AND d <= '2026-11-28' GROUP BY 1,2),
cand AS (SELECT q.br, q.customer_id, q.sc_quote_id, ROW_NUMBER() OVER (PARTITION BY q.br, q.customer_id ORDER BY q.d DESC) rn FROM qs q JOIN r2p r ON r.br=q.br AND r.customer_id=q.customer_id WHERE q.stage = 'production_start' AND q.d <= r.r2p),
chosen AS (SELECT br, customer_id, sc_quote_id FROM cand WHERE rn=1),
l AS (SELECT c.br, c.customer_id, l.module_id, l.module_object_id, l.quote_id, l.sku_type, l.nucleus_sp sp, DECODE(REGEXP_REPLACE(REGEXP_REPLACE(l.category, '^D-', ''), '-(DC|QP)$', ''), 'Storio', 'Wardrobe', REGEXP_REPLACE(REGEXP_REPLACE(l.category, '^D-', ''), '-(DC|QP)$', '')) cat FROM HDW.DATAMART.SCPRO_SKU_QUOTES_LINES_2 l JOIN chosen c ON c.br='HL' AND c.sc_quote_id=l.quote_id
 UNION ALL SELECT c.br, c.customer_id, l.module_id, l.module_object_id, l.quote_id, l.sku_type, l.nucleus_sp, DECODE(REGEXP_REPLACE(REGEXP_REPLACE(l.category, '^D-', ''), '-(DC|QP)$', ''), 'Storio', 'Wardrobe', REGEXP_REPLACE(REGEXP_REPLACE(l.category, '^D-', ''), '-(DC|QP)$', '')) FROM HDW.DATAMART.SCPRO_SKU_QUOTES_LINES_DC l JOIN chosen c ON c.br='DC' AND c.sc_quote_id=l.quote_id),
cats AS (SELECT br, cat, COUNT(DISTINCT customer_id) homes, ROUND(SUM(sp)) sp, COUNT(DISTINCT quote_id || '|' || module_object_id) pieces, COUNT(DISTINCT module_id) modules FROM l GROUP BY 1, 2),
types AS (SELECT br, sku_type, COUNT(DISTINCT customer_id) homes, ROUND(SUM(sp)) sp FROM l GROUP BY 1, 2),
tot AS (SELECT br, COUNT(DISTINCT customer_id) homes, ROUND(SUM(sp)) sp, COUNT(DISTINCT quote_id || '|' || module_object_id) pieces, COUNT(DISTINCT module_id) modules FROM l GROUP BY 1),
lk AS (SELECT br, COUNT(*) n FROM chosen GROUP BY 1)
SELECT (SELECT LISTAGG(br || ':' || stage || ':' || quotes || ':' || homes, ';') FROM funnel) funnel,
 (SELECT LISTAGG(br || ':' || quotes || ':' || homes, ';') FROM allq) allq,
 (SELECT LISTAGG(br || ':' || cat || ':' || homes || ':' || sp || ':' || pieces || ':' || modules, ';') FROM cats) cats,
 (SELECT LISTAGG(br || ':' || sku_type || ':' || homes || ':' || sp, ';') FROM types) types,
 (SELECT LISTAGG(br || ':' || homes || ':' || sp || ':' || pieces || ':' || modules, ';') FROM tot) tot,
 (SELECT LISTAGG(br || ':' || n, ';') FROM lk) looked;

-- 2. Every Nucleus item on the R2P quotes: homes and list value (the same chosen quotes as above)
-- (repeat the CTEs qs, r2p, cand, chosen from query 1)
-- SELECT COUNT(*) n, LISTAGG(br || '^' || t || '^' || nid || '^' || nn || '^' || homes || '^' || sp, '\n') WITHIN GROUP (ORDER BY br, sp DESC) t
-- FROM (SELECT br, t, nid, ANY_VALUE(REPLACE(nn, '^', ' ')) nn, COUNT(DISTINCT customer_id) homes, ROUND(SUM(sp)) sp FROM <every line of the chosen quotes> WHERE nid IS NOT NULL GROUP BY 1, 2, 3)

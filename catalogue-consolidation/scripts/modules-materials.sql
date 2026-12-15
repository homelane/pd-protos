-- Catalogue Consolidation: every material on a set's quotes by Nucleus ID, the agreed rule (12 months of design
-- finalisation on R2P, both brands; PD, 28 Nov 2026: "track the RM codes ... we really need to be able to see what
-- material usage is low"). One row a material: its line type (Core Material, Family & Variant, Edgeband, Hardware), its
-- Nucleus name, every SAP RM code its lines carry, its unit, homes, modules, quantity, selling price and cost (qty x BSP).
-- The set's categories are the same as scripts/modules-use.sql: replace {{CATS}} ('Kitchen', or 'Wardrobe', 'Loft',
-- 'Storage'). Page the result through RESULT_SCAN and save it as .data/modules-use/<set>-materials.json, rows of
-- [br, type, nucleus id, name, sap codes (comma separated), unit, homes, modules, qty, sp, cost].
WITH qs AS (SELECT 'HL' br, sc_quote_id, customer_id, stage, TRY_TO_DATE(LEFT(reached_date::string,10)) d FROM HDW.DATAMART.SCPRO_SKU_QUOTES_2 UNION ALL SELECT 'DC', sc_quote_id, customer_id, stage, TRY_TO_DATE(LEFT(reached_date::string,10)) FROM HDW.DATAMART.SCPRO_SKU_QUOTES_DC),
r2p AS (SELECT br, customer_id, MAX(d) r2p FROM qs WHERE stage='production_start' AND d > '2025-11-28' AND d <= '2026-11-28' GROUP BY 1,2),
cand AS (SELECT q.br, q.customer_id, q.sc_quote_id, r.r2p, ROW_NUMBER() OVER (PARTITION BY q.br, q.customer_id ORDER BY q.d DESC) rn FROM qs q JOIN r2p r ON r.br=q.br AND r.customer_id=q.customer_id WHERE q.stage = 'production_start' AND q.d <= r.r2p),
chosen AS (SELECT br, customer_id, sc_quote_id, r2p FROM cand WHERE rn=1),
raw AS (
  SELECT * FROM (
    SELECT c.br, c.customer_id, l.module_id, l.sku_type t, l.nucleus_id nid, l.nucleus_name nn, l.erp_sku_id erp, l.nucleus_uom u, l.nucleus_qty q, l.nucleus_bsp bsp, l.nucleus_sp sp,
      DECODE(REGEXP_REPLACE(REGEXP_REPLACE(l.category, '^D-', ''), '-(DC|QP)$', ''), 'Storio', 'Wardrobe', REGEXP_REPLACE(REGEXP_REPLACE(l.category, '^D-', ''), '-(DC|QP)$', '')) cat
    FROM HDW.DATAMART.SCPRO_SKU_QUOTES_LINES_2 l JOIN chosen c ON c.br='HL' AND c.sc_quote_id=l.quote_id
    UNION ALL
    SELECT c.br, c.customer_id, l.module_id, l.sku_type, l.nucleus_id, l.nucleus_name, l.erp_sku_id, l.nucleus_uom, l.nucleus_qty, l.nucleus_bsp, l.nucleus_sp,
      DECODE(REGEXP_REPLACE(REGEXP_REPLACE(l.category, '^D-', ''), '-(DC|QP)$', ''), 'Storio', 'Wardrobe', REGEXP_REPLACE(REGEXP_REPLACE(l.category, '^D-', ''), '-(DC|QP)$', '')) cat
    FROM HDW.DATAMART.SCPRO_SKU_QUOTES_LINES_DC l JOIN chosen c ON c.br='DC' AND c.sc_quote_id=l.quote_id)
  WHERE cat IN ({{CATS}}))
SELECT br, t, nid, ANY_VALUE(nn) nn, LISTAGG(DISTINCT NULLIF(erp,''), ',') erp, ANY_VALUE(u) u, COUNT(DISTINCT customer_id) homes, COUNT(DISTINCT module_id) mods, ROUND(SUM(q),1) qty, ROUND(SUM(sp),0) sp, ROUND(SUM(q*bsp),0) cost
FROM raw WHERE nid IS NOT NULL GROUP BY 1, 2, 3 ORDER BY 1, 7 DESC

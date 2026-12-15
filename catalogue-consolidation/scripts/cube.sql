-- Project Atom: the simulation cube (PD, 28 Nov 2026: "we need to test out different cuts of data ... run multiple
-- simulations ... without having to query Snowflake every time"). Every home that reached R2P in the 12 months, on its
-- R2P quote, reduced to the links any cut needs: which inputs each module carries (cost and homes per pair), which
-- modules each home has, and which inputs each home used, with a dictionary of input keys. Keys and classes as in
-- scripts/r2p.sql; processing (DesignCafe's installation line) left out. One run; the four text columns are read in
-- pages and saved by scripts/pages.mjs (kind cube) into .data/cube/. IDs and amounts only.
WITH qs AS (SELECT 'HL' br, sc_quote_id, customer_id, stage, TRY_TO_DATE(LEFT(reached_date::string,10)) d FROM HDW.DATAMART.SCPRO_SKU_QUOTES_2 UNION ALL SELECT 'DC', sc_quote_id, customer_id, stage, TRY_TO_DATE(LEFT(reached_date::string,10)) FROM HDW.DATAMART.SCPRO_SKU_QUOTES_DC),
r2p AS (SELECT br, customer_id, MAX(d) r2p FROM qs WHERE stage='production_start' AND d > '2025-11-28' AND d <= '2026-11-28' GROUP BY 1,2),
rq AS (SELECT br, customer_id, sc_quote_id, r2p FROM (SELECT q.br, q.customer_id, q.sc_quote_id, r.r2p, ROW_NUMBER() OVER (PARTITION BY q.br, q.customer_id ORDER BY q.d DESC) k FROM qs q JOIN r2p r ON r.br=q.br AND r.customer_id=q.customer_id WHERE q.stage='production_start' AND q.d <= r.r2p) WHERE k=1),
all_lines AS (
  SELECT c.br, c.customer_id, l.quote_id, l.module_id, l.sku_type, l.part_description pd, l.nucleus_id nid, l.erp_sku_id rm, l.nucleus_uom u, l.nucleus_qty q, l.nucleus_bsp bsp, l.nucleus_sp sp, NULLIF(TRIM(l.sku_name), '') sn, NULLIF(l.handle_id::string, '') hid, TRIM(l.family) fam, TRIM(l.variant) var, l.nucleus_name nn,
    DECODE(REGEXP_REPLACE(REGEXP_REPLACE(l.category, '^D-', ''), '-(DC|QP)$', ''), 'Storio', 'Wardrobe', REGEXP_REPLACE(REGEXP_REPLACE(l.category, '^D-', ''), '-(DC|QP)$', '')) cat
  FROM HDW.DATAMART.SCPRO_SKU_QUOTES_LINES_2 l JOIN rq c ON c.br='HL' AND c.sc_quote_id=l.quote_id
  UNION ALL
  SELECT c.br, c.customer_id, l.quote_id, l.module_id, l.sku_type, l.part_description, l.nucleus_id, l.erp_sku_id, l.nucleus_uom, l.nucleus_qty, l.nucleus_bsp, l.nucleus_sp, NULLIF(TRIM(l.sku_name), ''), NULLIF(l.handle_id::string, ''), TRIM(l.family), TRIM(l.variant), l.nucleus_name,
    DECODE(REGEXP_REPLACE(REGEXP_REPLACE(l.category, '^D-', ''), '-(DC|QP)$', ''), 'Storio', 'Wardrobe', REGEXP_REPLACE(REGEXP_REPLACE(l.category, '^D-', ''), '-(DC|QP)$', ''))
  FROM HDW.DATAMART.SCPRO_SKU_QUOTES_LINES_DC l JOIN rq c ON c.br='DC' AND c.sc_quote_id=l.quote_id),
qsp AS (SELECT br, customer_id, quote_id, SUM(sp) sp FROM all_lines GROUP BY 1, 2, 3),
hl AS (SELECT quote_id, MAX(woodwork_post_discount) / NULLIF(MAX(woodwork_pre_discount), 0) f FROM HDW.DATAMART.CATEGORY_WW_AND_ACC GROUP BY 1),
dc AS (SELECT customer_id, MAX(cv_modular_amount) amt FROM HDW.DATAMART.DC_LEAD_CATEGORY_HANDOVER_DATA WHERE customer_id IS NOT NULL GROUP BY 1),
f0 AS (SELECT qsp.br, qsp.customer_id, qsp.quote_id, IFF(qsp.br = 'HL', hl.f, dc.amt / NULLIF(qsp.sp, 0)) f FROM qsp LEFT JOIN hl ON qsp.br = 'HL' AND hl.quote_id = qsp.quote_id LEFT JOIN dc ON qsp.br = 'DC' AND dc.customer_id = qsp.customer_id),
fmed AS (SELECT br, MEDIAN(f) m FROM f0 WHERE f BETWEEN 0.3 AND 1.2 GROUP BY 1),
fh AS (SELECT f0.br, f0.quote_id, IFF(f0.f BETWEEN 0.3 AND 1.2, f0.f, fmed.m) f, IFF(f0.f BETWEEN 0.3 AND 1.2, 1, 0) own FROM f0 JOIN fmed ON fmed.br = f0.br),
sap AS (SELECT material, SUM(inventory_value) / NULLIF(SUM(inventory_qty), 0) unit, ANY_VALUE(material_description) d FROM HDW.UTILS.V_SAP360_INVENTORY WHERE inventory_qty > 0 AND inventory_value > 0 GROUP BY 1),
cand_buy AS (
  SELECT a.nid, a.sku_type, a.rm, MEDIAN(a.bsp) bsp, SUM(a.q * a.bsp) w,
    sap.unit / CASE WHEN a.sku_type = 'Hardware' THEN 1 ELSE COALESCE(TRY_TO_NUMBER(REGEXP_SUBSTR(sap.d, '(\\d+)[xX](\\d+)', 1, 1, 'e', 1)) * TRY_TO_NUMBER(REGEXP_SUBSTR(sap.d, '(\\d+)[xX](\\d+)', 1, 1, 'e', 2)), 32) END unit_cost
  FROM all_lines a JOIN sap ON sap.material = a.rm
  WHERE a.br = 'HL' AND a.rm NOT LIKE '%,%' AND a.bsp > 1
    AND (a.sku_type = 'Hardware' OR (a.sku_type = 'Core Material' AND sap.d NOT ILIKE 'Laminate%') OR (a.sku_type = 'Family & Variant' AND sap.d ILIKE 'Laminate%'))
  GROUP BY 1, 2, 3, sap.unit, sap.d),
buy AS (SELECT nid, SUM(unit_cost * w) / SUM(w) unit_cost FROM cand_buy WHERE unit_cost / bsp BETWEEN 0.05 AND 1.5 GROUP BY 1),
rt AS (SELECT a.sku_type t, SUM(a.q * b.unit_cost) / SUM(a.q * a.bsp) r FROM all_lines a JOIN buy b ON b.nid = a.nid WHERE a.br = 'HL' AND a.bsp > 1 GROUP BY 1),
rall AS (SELECT SUM(a.q * b.unit_cost) / SUM(a.q * a.bsp) r FROM all_lines a JOIN buy b ON b.nid = a.nid WHERE a.br = 'HL' AND a.bsp > 1),
y AS (
  SELECT a.br, a.customer_id, a.quote_id, a.module_id, a.q, a.u, a.sp, a.sp * fh.f net, fh.own,
    CASE WHEN a.cat = 'Kitchen' THEN 'k' WHEN a.cat IN ('Wardrobe', 'Loft', 'Storage') THEN 'w' WHEN a.cat IN ('Miscelleneous', 'Accent Furniture', 'Space Savers', 'Parna', 'Tula') THEN 'o' ELSE 'r' END st,
    CASE WHEN a.pd ILIKE 'Proc%' THEN 'processing' WHEN a.sku_type = 'Core Material' THEN 'board' WHEN a.sku_type = 'Family & Variant' THEN 'finish'
         WHEN a.sku_type = 'Edgeband' THEN 'edge' WHEN a.sku_type = 'Hardware' AND a.pd ILIKE 'Handle%' AND a.hid IS NOT NULL THEN 'handle'
         WHEN a.nid IS NULL THEN 'other' WHEN LEFT(a.nid::string, 2) = '25' THEN 'hardware' WHEN LEFT(a.nid::string, 2) = '24' THEN 'accessory'
         WHEN LEFT(a.nid::string, 2) = '28' THEN 'glass' WHEN LEFT(a.nid::string, 2) = '27' THEN 'legs' WHEN LEFT(a.nid::string, 2) = '22' THEN 'profile' ELSE 'other' END cls,
    CASE WHEN a.pd ILIKE 'Proc%' THEN 'pd:' || TRIM(a.pd)
         WHEN a.sku_type = 'Family & Variant' AND a.sn IS NOT NULL THEN 'ss:' || a.nid || '|' || a.sn
         WHEN a.sku_type = 'Family & Variant' AND (a.fam ILIKE '%acrylic%' OR a.fam ILIKE '%membrane%' OR a.fam ILIKE 'PU%' OR a.fam ILIKE '%floor to ceiling%' OR a.fam ILIKE '%alumin%') THEN 'x:' || a.fam || '|' || a.var || '|' || TRIM(SPLIT_PART(a.nn, '_', 5))
         WHEN a.sku_type = 'Hardware' AND a.pd ILIKE 'Handle%' AND a.hid IS NOT NULL THEN 'h:' || a.hid
         WHEN a.nid IS NOT NULL THEN 'id:' || a.sku_type || '|' || a.nid
         ELSE 'pd:' || COALESCE(TRIM(a.pd), '') END mk,
    CASE WHEN a.pd ILIKE 'Proc%' THEN a.sp
         WHEN b.nid IS NOT NULL AND a.bsp > 1 THEN a.q * b.unit_cost
         ELSE IFF(a.q * a.bsp > 0, a.q * a.bsp, a.sp) * COALESCE(rt.r, rall.r) END cost,
    CASE WHEN a.pd ILIKE 'Proc%' THEN 'v' WHEN b.nid IS NOT NULL AND a.bsp > 1 THEN 's' WHEN rt.r IS NOT NULL THEN 'r' ELSE 'a' END src,
    a.nn
  FROM all_lines a JOIN fh ON fh.br = a.br AND fh.quote_id = a.quote_id LEFT JOIN buy b ON b.nid = a.nid LEFT JOIN rt ON rt.t = a.sku_type CROSS JOIN rall)
, kd AS (SELECT br, mk, ANY_VALUE(cls) cls, ROW_NUMBER() OVER (ORDER BY br, mk) k FROM y WHERE cls <> 'processing' GROUP BY br, mk),
yk AS (SELECT y.*, kd.k FROM y JOIN kd ON kd.br = y.br AND kd.mk = y.mk),
mi AS (SELECT br, st, module_id, k, ROUND(SUM(cost)) c, COUNT(DISTINCT customer_id) h FROM yk GROUP BY 1, 2, 3, 4)
SELECT n_keys, n_mods, n_homes, LENGTH(dict) l_dict, LENGTH(mi) l_mi, LENGTH(hm) l_hm, LENGTH(hi) l_hi, dict, mi, hm, hi FROM (
SELECT (SELECT COUNT(*) FROM kd) n_keys, (SELECT COUNT(*) FROM (SELECT DISTINCT br, st, module_id FROM yk)) n_mods, (SELECT COUNT(DISTINCT br || customer_id) FROM yk) n_homes,
  (SELECT LISTAGG(k || '^' || br || '^' || cls || '^' || REPLACE(mk, '^', ' '), '\n') WITHIN GROUP (ORDER BY k) FROM kd) dict,
  (SELECT LISTAGG(br || '^' || st || '^' || COALESCE(module_id::string, '') || '^' || pairs, '\n') FROM (SELECT br, st, module_id, LISTAGG(k || ':' || c || ':' || h, ',') WITHIN GROUP (ORDER BY k) pairs FROM mi GROUP BY 1, 2, 3)) mi,
  (SELECT LISTAGG(br || '^' || customer_id || '^' || ms, '\n') FROM (SELECT br, customer_id, LISTAGG(DISTINCT st || COALESCE(module_id::string, ''), ',') ms FROM yk GROUP BY 1, 2)) hm,
  (SELECT LISTAGG(br || '^' || customer_id || '^' || ks, '\n') FROM (SELECT br, customer_id, LISTAGG(DISTINCT k, ',') ks FROM yk GROUP BY 1, 2)) hi)


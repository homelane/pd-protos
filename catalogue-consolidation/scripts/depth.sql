-- Project Atom (Catalogue Consolidation): the depth of every material and module (PD, 28 Nov 2026: "two ways of
-- computation: the number of projects in which that material was used ... by cost: how much that material was used for";
-- "it's not just about the width of projects ... but the depth"). The agreed rule (12 months of design finalisation on
-- R2P, both brands), every line of every chosen quote, at the keys each input loop already counts homes by, so an item's
-- depth sits on the same footing as its homes:
--   id  a line type and Nucleus ID (boards 45+, edge bands 21+, hardware 25+, accessories 24+ and 28+, legs 27+)
--   ss  a laminate: its finish series and "name_maker code" (scripts/use-shades.sql)
--   x   an acrylic, membrane, PU or floor-to-ceiling front: finish type, series and the code in the panel name
--       (scripts/use-fronts.sql)
--   h   a handle: the handle line itself, by HANDLE_ID
--   m   a module: its value and the value of the projects it sat in (each home's whole quote, after discount), the
--       last in the cost column
-- For each: homes, quantity (in the line's own unit: sq ft, metres, pieces), list value, value after the home's own
-- discount, and buying cost (as scripts/modules-margins.sql: SAP's valuation price by the item's RM code, else its type's
-- measured ratio; edge bands have no buying price of their own, so their cost is left out). Counts and amounts only.
WITH qs AS (SELECT 'HL' br, sc_quote_id, customer_id, stage, TRY_TO_DATE(LEFT(reached_date::string,10)) d FROM HDW.DATAMART.SCPRO_SKU_QUOTES_2 UNION ALL SELECT 'DC', sc_quote_id, customer_id, stage, TRY_TO_DATE(LEFT(reached_date::string,10)) FROM HDW.DATAMART.SCPRO_SKU_QUOTES_DC),
r2p AS (SELECT br, customer_id, MAX(d) r2p FROM qs WHERE stage='production_start' AND d > '2025-11-28' AND d <= '2026-11-28' GROUP BY 1,2),
cand AS (SELECT q.br, q.customer_id, q.sc_quote_id, r.r2p, ROW_NUMBER() OVER (PARTITION BY q.br, q.customer_id ORDER BY q.d DESC) rn FROM qs q JOIN r2p r ON r.br=q.br AND r.customer_id=q.customer_id WHERE q.stage = 'production_start' AND q.d <= r.r2p),
chosen AS (SELECT br, customer_id, sc_quote_id, r2p FROM cand WHERE rn=1),
all_lines AS (
  SELECT c.br, c.customer_id, l.quote_id, l.module_id, l.sku_type, l.part_description pd, l.nucleus_id nid, l.erp_sku_id rm, l.nucleus_uom u, l.nucleus_qty q, l.nucleus_bsp bsp, l.nucleus_sp sp, NULLIF(TRIM(l.sku_name), '') sn, NULLIF(l.handle_id::string, '') hid, TRIM(l.family) fam, TRIM(l.variant) var, l.nucleus_name nn,
    DECODE(REGEXP_REPLACE(REGEXP_REPLACE(l.category, '^D-', ''), '-(DC|QP)$', ''), 'Storio', 'Wardrobe', REGEXP_REPLACE(REGEXP_REPLACE(l.category, '^D-', ''), '-(DC|QP)$', '')) cat
  FROM HDW.DATAMART.SCPRO_SKU_QUOTES_LINES_2 l JOIN chosen c ON c.br='HL' AND c.sc_quote_id=l.quote_id
  UNION ALL
  SELECT c.br, c.customer_id, l.quote_id, l.module_id, l.sku_type, l.part_description, l.nucleus_id, l.erp_sku_id, l.nucleus_uom, l.nucleus_qty, l.nucleus_bsp, l.nucleus_sp, NULLIF(TRIM(l.sku_name), ''), NULLIF(l.handle_id::string, ''), TRIM(l.family), TRIM(l.variant), l.nucleus_name,
    DECODE(REGEXP_REPLACE(REGEXP_REPLACE(l.category, '^D-', ''), '-(DC|QP)$', ''), 'Storio', 'Wardrobe', REGEXP_REPLACE(REGEXP_REPLACE(l.category, '^D-', ''), '-(DC|QP)$', ''))
  FROM HDW.DATAMART.SCPRO_SKU_QUOTES_LINES_DC l JOIN chosen c ON c.br='DC' AND c.sc_quote_id=l.quote_id),
-- each home's discount: net over list
qsp AS (SELECT br, customer_id, quote_id, SUM(sp) sp FROM all_lines GROUP BY 1, 2, 3),
hl AS (SELECT quote_id, MAX(woodwork_post_discount) / NULLIF(MAX(woodwork_pre_discount), 0) f FROM HDW.DATAMART.CATEGORY_WW_AND_ACC GROUP BY 1),
dc AS (SELECT customer_id, MAX(cv_modular_amount) amt FROM HDW.DATAMART.DC_LEAD_CATEGORY_HANDOVER_DATA WHERE customer_id IS NOT NULL GROUP BY 1),
f0 AS (SELECT qsp.br, qsp.customer_id, qsp.quote_id, IFF(qsp.br = 'HL', hl.f, dc.amt / NULLIF(qsp.sp, 0)) f FROM qsp LEFT JOIN hl ON qsp.br = 'HL' AND hl.quote_id = qsp.quote_id LEFT JOIN dc ON qsp.br = 'DC' AND dc.customer_id = qsp.customer_id),
fmed AS (SELECT br, MEDIAN(f) m FROM f0 WHERE f BETWEEN 0.3 AND 1.2 GROUP BY 1),
fh AS (SELECT f0.br, f0.quote_id, IFF(f0.f BETWEEN 0.3 AND 1.2, f0.f, fmed.m) f, IFF(f0.f BETWEEN 0.3 AND 1.2, 1, 0) own FROM f0 JOIN fmed ON fmed.br = f0.br),
-- buying prices: SAP's valuation price a unit, for an item whose RM code gives it cleanly
sap AS (SELECT material, SUM(inventory_value) / NULLIF(SUM(inventory_qty), 0) unit, ANY_VALUE(material_description) d FROM HDW.UTILS.V_SAP360_INVENTORY WHERE inventory_qty > 0 AND inventory_value > 0 GROUP BY 1),
cand_buy AS (
  SELECT a.nid, a.sku_type, a.rm, MEDIAN(a.bsp) bsp, SUM(a.q * a.bsp) w,
    sap.unit / CASE WHEN a.sku_type = 'Hardware' THEN 1 ELSE COALESCE(TRY_TO_NUMBER(REGEXP_SUBSTR(sap.d, '(\\d+)[xX](\\d+)', 1, 1, 'e', 1)) * TRY_TO_NUMBER(REGEXP_SUBSTR(sap.d, '(\\d+)[xX](\\d+)', 1, 1, 'e', 2)), 32) END unit_cost
  FROM all_lines a JOIN sap ON sap.material = a.rm
  WHERE a.br = 'HL' AND a.rm NOT LIKE '%,%' AND a.bsp > 1
    AND (a.sku_type = 'Hardware' OR (a.sku_type = 'Core Material' AND sap.d NOT ILIKE 'Laminate%') OR (a.sku_type = 'Family & Variant' AND sap.d ILIKE 'Laminate%'))
  GROUP BY 1, 2, 3, sap.unit, sap.d),
buy AS (SELECT nid, ANY_VALUE(sku_type) t, SUM(unit_cost * w) / SUM(w) unit_cost, MEDIAN(bsp) bsp, LISTAGG(DISTINCT rm, ',') rms FROM cand_buy WHERE unit_cost / bsp BETWEEN 0.05 AND 1.5 GROUP BY 1),
rt AS (SELECT a.sku_type t, SUM(a.q * b.unit_cost) / SUM(a.q * a.bsp) r FROM all_lines a JOIN buy b ON b.nid = a.nid WHERE a.br = 'HL' AND a.bsp > 1 GROUP BY 1),
rall AS (SELECT SUM(a.q * b.unit_cost) / SUM(a.q * a.bsp) r FROM all_lines a JOIN buy b ON b.nid = a.nid WHERE a.br = 'HL' AND a.bsp > 1),
y AS (
  SELECT a.*, fh.f,
    CASE WHEN a.pd ILIKE 'Proc%' THEN a.sp WHEN a.sku_type = 'Edgeband' THEN NULL
         WHEN b.nid IS NOT NULL AND a.bsp > 1 THEN a.q * b.unit_cost
         ELSE a.q * a.bsp * COALESCE(rt.r, rall.r) END cost
  FROM all_lines a JOIN fh ON fh.br = a.br AND fh.quote_id = a.quote_id LEFT JOIN buy b ON b.nid = a.nid LEFT JOIN rt ON rt.t = a.sku_type CROSS JOIN rall),
proj AS (SELECT br, customer_id, SUM(sp * f) pnet FROM y GROUP BY 1, 2),
mh AS (SELECT DISTINCT br, module_id, customer_id FROM y WHERE module_id IS NOT NULL),
mp AS (SELECT mh.br, mh.module_id, SUM(p.pnet) pnet FROM mh JOIN proj p ON p.br = mh.br AND p.customer_id = mh.customer_id GROUP BY 1, 2),
mm AS (SELECT br, module_id, COUNT(DISTINCT customer_id) h, SUM(sp) sp, SUM(sp * f) net FROM y WHERE module_id IS NOT NULL GROUP BY 1, 2),
g AS (
  SELECT br, 'id' lvl, sku_type || '|' || nid k, COUNT(DISTINCT customer_id) h, SUM(q) q, ANY_VALUE(u) u, SUM(sp) sp, SUM(sp * f) net, SUM(cost) cost FROM y WHERE nid IS NOT NULL GROUP BY 1, 3
  UNION ALL SELECT br, 'ss', nid || '|' || sn, COUNT(DISTINCT customer_id), SUM(q), ANY_VALUE(u), SUM(sp), SUM(sp * f), SUM(cost) FROM y WHERE sku_type = 'Family & Variant' AND sn IS NOT NULL GROUP BY 1, 3
  UNION ALL SELECT br, 'x', fam || '|' || var || '|' || TRIM(SPLIT_PART(nn, '_', 5)), COUNT(DISTINCT customer_id), SUM(q), ANY_VALUE(u), SUM(sp), SUM(sp * f), SUM(cost) FROM y a WHERE a.sku_type IN ('Family & Variant', 'Core Material') AND (a.fam ILIKE '%acrylic%' OR a.fam ILIKE '%membrane%' OR a.fam ILIKE 'PU%' OR a.fam ILIKE '%floor to ceiling%' OR a.fam ILIKE '%alumin%') GROUP BY 1, 3
  UNION ALL SELECT br, 'h', hid, COUNT(DISTINCT customer_id), SUM(q), ANY_VALUE(u), SUM(sp), SUM(sp * f), SUM(cost) FROM y WHERE hid IS NOT NULL AND sku_type = 'Hardware' AND pd ILIKE 'Handle%' GROUP BY 1, 3
  UNION ALL SELECT mm.br, 'm', mm.module_id::string, mm.h, NULL, NULL, mm.sp, mm.net, mp.pnet FROM mm JOIN mp ON mp.br = mm.br AND mp.module_id = mm.module_id)
SELECT COUNT(*) n, LISTAGG(br || '^' || lvl || '^' || REPLACE(k, '^', ' ') || '^' || h || '^' || COALESCE(ROUND(q, 1)::string, '') || '^' || COALESCE(u, '') || '^' || COALESCE(ROUND(sp)::string, '') || '^' || COALESCE(ROUND(net)::string, '') || '^' || COALESCE(ROUND(cost)::string, ''), '\n') WITHIN GROUP (ORDER BY br, lvl, sp DESC) t,
  (SELECT LISTAGG(br || '=' || ROUND(SUM_NET), ',') FROM (SELECT br, SUM(pnet) SUM_NET FROM proj GROUP BY 1)) totals
FROM g WHERE k IS NOT NULL

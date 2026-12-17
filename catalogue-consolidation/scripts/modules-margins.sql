-- Catalogue Consolidation: what each module sells for and what its materials cost (PD, 28 Nov 2026: "go ahead with
-- pricing and margins"). The agreed rule (12 months to R2P, each home on its R2P quote, both brands), every line of a module
-- in the kitchen, wardrobe, loft and storage categories, one row a module with its layers:
--   list   the quote line's selling price (Nucleus: quantity x base rate x markup; only boards and laminates carry a
--          markup, edge band and hardware sell at their base rate)
--   net    the list price after the home's own discount: HomeLane, the quote's woodwork after discount over before
--          (CATEGORY_WW_AND_ACC; accessories, about 5% of a quote, get less discount, so this slightly understates net); DesignCafe, the home's current modular value over
--          its quote's list (DC_LEAD_CATEGORY_HANDOVER_DATA). A home with no figure takes its brand's median.
--   base   quantity x Nucleus base rate, which is not HomeLane's cost (base rates run 2 to 3 times the buying price)
--   cost   quantity x the buying price: SAP's valuation price (stock value over stock quantity, a unit price only; no
--          stock figure is kept) for the line's own item where its RM code gives it cleanly (hardware a piece; boards
--          and laminates a sheet, over the sheet's size in square feet); else the base rate times its line type's
--          measured ratio of buying price to base rate (HomeLane's lines). Edge bands carry no RM code of their own,
--          so they take the measured ratio of every line. A processing charge is costed at itself.
--   known  the part of cost from an item's own buying price
-- Counts and amounts only, no customer data. Replace {{CATS}} as in scripts/modules-use.sql (all four for margins).
WITH qs AS (SELECT 'HL' br, sc_quote_id, customer_id, stage, TRY_TO_DATE(LEFT(reached_date::string,10)) d FROM HDW.DATAMART.SCPRO_SKU_QUOTES_2 UNION ALL SELECT 'DC', sc_quote_id, customer_id, stage, TRY_TO_DATE(LEFT(reached_date::string,10)) FROM HDW.DATAMART.SCPRO_SKU_QUOTES_DC),
r2p AS (SELECT br, customer_id, MAX(d) r2p FROM qs WHERE stage='production_start' AND d > '2025-11-28' AND d <= '2026-11-28' GROUP BY 1,2),
cand AS (SELECT q.br, q.customer_id, q.sc_quote_id, r.r2p, ROW_NUMBER() OVER (PARTITION BY q.br, q.customer_id ORDER BY q.d DESC) rn FROM qs q JOIN r2p r ON r.br=q.br AND r.customer_id=q.customer_id WHERE q.stage = 'production_start' AND q.d <= r.r2p),
chosen AS (SELECT br, customer_id, sc_quote_id, r2p FROM cand WHERE rn=1),
all_lines AS (
  SELECT c.br, c.customer_id, l.quote_id, l.module_id, l.sku_type, l.part_description pd, l.nucleus_id nid, l.erp_sku_id rm, l.nucleus_uom u, l.nucleus_qty q, l.nucleus_bsp bsp, l.nucleus_sp sp,
    DECODE(REGEXP_REPLACE(REGEXP_REPLACE(l.category, '^D-', ''), '-(DC|QP)$', ''), 'Storio', 'Wardrobe', REGEXP_REPLACE(REGEXP_REPLACE(l.category, '^D-', ''), '-(DC|QP)$', '')) cat
  FROM HDW.DATAMART.SCPRO_SKU_QUOTES_LINES_2 l JOIN chosen c ON c.br='HL' AND c.sc_quote_id=l.quote_id
  UNION ALL
  SELECT c.br, c.customer_id, l.quote_id, l.module_id, l.sku_type, l.part_description, l.nucleus_id, l.erp_sku_id, l.nucleus_uom, l.nucleus_qty, l.nucleus_bsp, l.nucleus_sp,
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
x AS (
  SELECT a.*, fh.f, fh.own,
    CASE
      WHEN sku_type = 'Hardware' THEN CASE
        WHEN pd ILIKE 'Hinge%' OR pd ILIKE 'Handle%' OR pd ILIKE 'Lift Up%' OR pd ILIKE 'Sliding System%' OR pd IN ('Alu Shutter', 'Glass', 'Rolling Shutter', 'Lock', 'Dummy', 'Fitting - Mirror / Glass', 'Shutter', 'Multi-part Shutter Panel', 'Brush Strip', 'Fitting - Straightener', 'Armadio Hardware') THEN 'front'
        WHEN pd ILIKE 'Channel%' OR pd ILIKE 'Drawer System%' THEN 'drawer'
        WHEN pd ILIKE 'Pull Out%' OR pd ILIKE 'Basket%' OR pd IN ('Insert', 'Wall Rack', 'Waste Bin', 'Corner Unit', 'Corner Accessories', 'Mat', 'Cube', 'Fitting - Home Office', 'Light', 'Midway') THEN 'accessory'
        WHEN pd IN ('Fitting - Shelf', 'Fitting - Wardrobe') THEN 'inner'
        WHEN pd ILIKE 'Proc%' THEN 'service'
        ELSE 'box' END
      WHEN pd ILIKE '%filler%' OR pd ILIKE '%infill%' THEN 'filler'
      WHEN pd ILIKE '%skirting%' OR pd ILIKE '%ripper%' THEN 'box'
      WHEN pd ILIKE '%shelf%' OR pd ILIKE '%shelve%' OR pd ILIKE 'removable%' THEN 'inner'
      WHEN pd ILIKE '%facia%' OR pd ILIKE '%fascia%' THEN 'drawer front'
      WHEN pd ILIKE '%drawer%' OR pd ILIKE '%tandem%' OR pd ILIKE '%tyrox%' OR pd ILIKE '%innotech%' OR pd ILIKE '%pnp%' OR pd ILIKE '%trolley%' OR pd ILIKE '%tray%' THEN 'drawer'
      WHEN pd ILIKE '%shutte%' OR pd ILIKE '%front%' OR pd ILIKE '%flap%' OR pd ILIKE '%dummy%' OR pd ILIKE '%door%' OR pd ILIKE '%lift up%' OR pd ILIKE 'DFB%' OR pd ILIKE '%hinged wardrobe%' THEN 'front'
      WHEN pd ILIKE '%side vertical%' THEN 'box'
      WHEN pd ILIKE '%partition%' OR pd ILIKE '%partion%' OR pd ILIKE '%vertical%' OR pd ILIKE '%middle%' OR pd ILIKE '%center%' OR pd ILIKE '%centre%' OR pd ILIKE '%blind%' OR pd ILIKE '%divider%' OR pd ILIKE '%support%' THEN 'inner'
      ELSE 'box' END layer,
    CASE WHEN a.pd ILIKE 'Proc%' THEN a.sp
         WHEN b.nid IS NOT NULL AND a.bsp > 1 THEN a.q * b.unit_cost
         ELSE a.q * a.bsp * COALESCE(rt.r, rall.r) END cost,
    IFF(b.nid IS NOT NULL AND a.bsp > 1 AND a.pd NOT ILIKE 'Proc%', a.q * b.unit_cost, 0) known
  FROM all_lines a JOIN fh ON fh.br = a.br AND fh.quote_id = a.quote_id LEFT JOIN buy b ON b.nid = a.nid LEFT JOIN rt ON rt.t = a.sku_type CROSS JOIN rall
  WHERE a.cat IN ({{CATS}}) AND a.module_id IS NOT NULL),
ly AS (SELECT br, module_id, layer, SUM(sp) sp, SUM(sp * f) net, SUM(q * bsp) base, SUM(cost) cost, SUM(known) known FROM x GROUP BY 1, 2, 3),
m AS (SELECT br, module_id, COUNT(DISTINCT customer_id) homes, SUM(sp) sp, SUM(sp * f) net, SUM(q * bsp) base, SUM(cost) cost, SUM(known) known, SUM(IFF(own = 1, sp, 0)) own_sp FROM x GROUP BY 1, 2)
SELECT m.br || '^' || m.module_id || '^' || m.homes || '^' || ROUND(m.sp) || '^' || ROUND(m.net) || '^' || ROUND(m.base) || '^' || ROUND(m.cost) || '^' || ROUND(m.known) || '^' || ROUND(m.own_sp) || '^' ||
  LISTAGG(ly.layer || ':' || ROUND(ly.sp) || ':' || ROUND(ly.net) || ':' || ROUND(ly.base) || ':' || ROUND(ly.cost) || ':' || ROUND(ly.known), ';') t, m.br, m.sp
FROM m JOIN ly ON ly.br = m.br AND ly.module_id = m.module_id
GROUP BY m.br, m.module_id, m.homes, m.sp, m.net, m.base, m.cost, m.known, m.own_sp
ORDER BY m.br, m.sp DESC

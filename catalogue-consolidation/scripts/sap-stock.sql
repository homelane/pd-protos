-- Project Atom: how easy each item is to keep in stock (PD, 29 Nov 2026: Category A is "most easily available, most
-- utilised, most easy to procure, and have no risk of running out", "pull SAP (yes MSL is what I meant)"). For every board
-- and hardware item on the R2P quotes of the 12 months to 28 Nov 2026 (the lines that carry the item's own SAP code), its
-- SAP stock today across plants (V_SAP360_INVENTORY): stock on hand, what production consumed in the last 90 days, open
-- purchase orders and the plants that hold it. One line a brand and key: brand^key^codes^plants^stock^used90^open_po.
-- Purchase-order lead times and vendors (SAP ME2N) are not readable with this login. IDs and amounts only.
WITH qs AS (SELECT 'HL' br, sc_quote_id, customer_id, stage, TRY_TO_DATE(LEFT(reached_date::string,10)) d FROM HDW.DATAMART.SCPRO_SKU_QUOTES_2 UNION ALL SELECT 'DC', sc_quote_id, customer_id, stage, TRY_TO_DATE(LEFT(reached_date::string,10)) FROM HDW.DATAMART.SCPRO_SKU_QUOTES_DC),
r2p AS (SELECT br, customer_id, MAX(d) r2p FROM qs WHERE stage='production_start' AND d > '2025-11-28' AND d <= '2026-11-28' GROUP BY 1,2),
rq AS (SELECT br, customer_id, sc_quote_id FROM (SELECT q.br, q.customer_id, q.sc_quote_id, ROW_NUMBER() OVER (PARTITION BY q.br, q.customer_id ORDER BY q.d DESC) k FROM qs q JOIN r2p r ON r.br=q.br AND r.customer_id=q.customer_id WHERE q.stage='production_start' AND q.d <= r.r2p) WHERE k=1),
l AS (
  SELECT DISTINCT c.br, l.sku_type, l.nucleus_id nid, TRIM(l.erp_sku_id) rm FROM HDW.DATAMART.SCPRO_SKU_QUOTES_LINES_2 l JOIN rq c ON c.br='HL' AND c.sc_quote_id=l.quote_id WHERE l.sku_type IN ('Core Material', 'Hardware') AND NULLIF(TRIM(l.erp_sku_id), '') IS NOT NULL
  UNION
  SELECT DISTINCT c.br, l.sku_type, l.nucleus_id, TRIM(l.erp_sku_id) FROM HDW.DATAMART.SCPRO_SKU_QUOTES_LINES_DC l JOIN rq c ON c.br='DC' AND c.sc_quote_id=l.quote_id WHERE l.sku_type IN ('Core Material', 'Hardware') AND NULLIF(TRIM(l.erp_sku_id), '') IS NOT NULL),
codes AS (SELECT DISTINCT br, sku_type, nid, TRIM(f.value::string) rm FROM l, LATERAL FLATTEN(SPLIT(l.rm, ',')) f WHERE TRIM(f.value::string) <> ''),
inv AS (SELECT material, COUNT(DISTINCT IFF(inventory_qty > 0, plant, NULL)) plants, SUM(inventory_qty) stock, SUM(bom_last_90_days) used90, SUM(open_po) open_po FROM HDW.UTILS.V_SAP360_INVENTORY GROUP BY 1),
g AS (SELECT c.br, 'id:' || c.sku_type || '|' || c.nid k, COUNT(DISTINCT c.rm) codes, MAX(COALESCE(i.plants, 0)) plants, ROUND(SUM(COALESCE(i.stock, 0)), 1) stock, ROUND(SUM(COALESCE(i.used90, 0)), 1) used90, ROUND(SUM(COALESCE(i.open_po, 0)), 1) open_po, COUNT(i.material) in_sap
  FROM codes c LEFT JOIN inv i ON i.material = c.rm GROUP BY 1, 2)
SELECT COUNT(*) n, LISTAGG(br || '^' || k || '^' || codes || '^' || in_sap || '^' || plants || '^' || stock || '^' || used90 || '^' || open_po, '~') WITHIN GROUP (ORDER BY br, k) stock FROM g

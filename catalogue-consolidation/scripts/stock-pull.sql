-- Project Atom: SAP stock beside every element of the year's R2P quotes (PD, 30 Nov 2026: "check for MSL and JIT and add
-- that as a factor here ... with the SAP stock pull"). For each quote key (brand and key, as scripts/quotes-store.sql
-- makes it), the SAP codes its lines carry; for each code, from SAP's inventory view, its purchasing group (MSL, JIT, DRP,
-- TRD, SER: MSL when any location holds it to a minimum stock level), today's stock and its value, open purchase orders
-- and the last 90 days' consumption, summed over every location. Two kinds of row, so an element made of several keys
-- counts a shared code once:
--   k^br^mk^code,code,…
--   c^code^group^stock_qty^stock_value^open_po^c90
-- HomeLane's lines carry SAP codes; DesignCafe's carry codes SAP's inventory view rarely has. Codes and amounts only.
-- Compressed (ZSTD), base64, pages of 240,000 characters tagged 'st:1@<start>' with the head row 'st:head'.
WITH qs AS (SELECT 'HL' br, sc_quote_id, customer_id, stage, TRY_TO_DATE(LEFT(reached_date::string,10)) d FROM HDW.DATAMART.SCPRO_SKU_QUOTES_2 UNION ALL SELECT 'DC', sc_quote_id, customer_id, stage, TRY_TO_DATE(LEFT(reached_date::string,10)) FROM HDW.DATAMART.SCPRO_SKU_QUOTES_DC),
r2p AS (SELECT br, customer_id, MAX(d) r2p FROM qs WHERE stage='production_start' AND d > '2025-11-28' AND d <= '2026-11-28' GROUP BY 1,2),
rq AS (SELECT br, customer_id, sc_quote_id FROM (SELECT q.br, q.customer_id, q.sc_quote_id, ROW_NUMBER() OVER (PARTITION BY q.br, q.customer_id ORDER BY q.d DESC, q.sc_quote_id DESC) k FROM qs q JOIN r2p r ON r.br=q.br AND r.customer_id=q.customer_id WHERE q.stage='production_start' AND q.d <= r.r2p) WHERE k=1),
l0 AS (
  SELECT c.br, l.sku_type, l.part_description pd, l.nucleus_id nid, NULLIF(TRIM(l.sku_name), '') sn, NULLIF(l.handle_id::string, '') hdl, TRIM(l.family) fam, TRIM(l.variant) var, l.nucleus_name nn, l.erp_sku_id erp FROM HDW.DATAMART.SCPRO_SKU_QUOTES_LINES_2 l JOIN rq c ON c.br='HL' AND c.sc_quote_id=l.quote_id
  UNION ALL
  SELECT c.br, l.sku_type, l.part_description, l.nucleus_id, NULLIF(TRIM(l.sku_name), ''), NULLIF(l.handle_id::string, ''), TRIM(l.family), TRIM(l.variant), l.nucleus_name, l.erp_sku_id FROM HDW.DATAMART.SCPRO_SKU_QUOTES_LINES_DC l JOIN rq c ON c.br='DC' AND c.sc_quote_id=l.quote_id),
l AS (SELECT br, erp,
  CASE WHEN pd ILIKE 'Proc%' THEN 'pd:' || TRIM(pd)
       WHEN sku_type = 'Family & Variant' AND sn IS NOT NULL THEN 'ss:' || nid || '|' || sn
       WHEN sku_type = 'Family & Variant' AND (fam ILIKE '%acrylic%' OR fam ILIKE '%membrane%' OR fam ILIKE 'PU%' OR fam ILIKE '%floor to ceiling%' OR fam ILIKE '%alumin%') THEN 'x:' || fam || '|' || var || '|' || TRIM(SPLIT_PART(nn, '_', 5))
       WHEN sku_type = 'Hardware' AND pd ILIKE 'Handle%' AND hdl IS NOT NULL THEN 'h:' || hdl
       WHEN nid IS NOT NULL THEN 'id:' || sku_type || '|' || nid
       ELSE 'pd:' || COALESCE(TRIM(pd), '') END mk FROM l0),
kc AS (SELECT DISTINCT l.br, l.mk, TRIM(s.value::string) code FROM l, LATERAL SPLIT_TO_TABLE(COALESCE(l.erp, ''), ',') s WHERE TRIM(s.value::string) <> ''),
inv AS (SELECT sku_code code, IFF(COUNT_IF(purchasing_group = 'MSL') > 0, 'MSL', MODE(purchasing_group)) grp, SUM(today_inventory) qty, SUM(inventory_value) val, SUM(open_pos) po, SUM(last_90_days_consumption) c90 FROM HDW.UTILS.INVENTORY_VIEW GROUP BY 1),
kr AS (SELECT CONCAT_WS('^', 'k', br, REPLACE(REPLACE(mk, '^', ' '), '\n', ' '), LISTAGG(code, ',') WITHIN GROUP (ORDER BY code)) r FROM kc GROUP BY br, mk),
cr AS (SELECT CONCAT_WS('^', 'c', inv.code, COALESCE(inv.grp, ''), ROUND(inv.qty, 2)::string, ROUND(inv.val, 2)::string, ROUND(inv.po, 2)::string, ROUND(inv.c90, 2)::string) r FROM inv WHERE inv.code IN (SELECT code FROM kc)),
t AS (SELECT LISTAGG(r, '\n') WITHIN GROUP (ORDER BY r) raw, COUNT_IF(LEFT(r, 2) = 'k^') n, COUNT_IF(LEFT(r, 2) = 'c^') found, (SELECT ROUND(SUM(val)) FROM inv WHERE code IN (SELECT code FROM kc)) val FROM (SELECT r FROM kr UNION ALL SELECT r FROM cr)),
z AS (SELECT n, found, val, LENGTH(raw) raw_len, BASE64_ENCODE(COMPRESS(raw, 'ZSTD(19)')) b64 FROM t),
pg AS (SELECT z.*, LENGTH(z.b64) len, s.seq, SUBSTR(z.b64, (s.seq - 1) * 240000 + 1, 240000) txt FROM z JOIN (SELECT SEQ4() + 1 seq FROM TABLE(GENERATOR(ROWCOUNT => 20))) s ON (s.seq - 1) * 240000 < LENGTH(z.b64))
SELECT 'st:head' tag, 0 len, (SELECT OBJECT_CONSTRUCT('n', n, 'found', found, 'value', val, 'raw', raw_len, 'len', LENGTH(b64))::string FROM z) txt
UNION ALL SELECT 'st:1@' || ((seq - 1) * 240000 + 1), len, txt FROM pg
ORDER BY 1 DESC

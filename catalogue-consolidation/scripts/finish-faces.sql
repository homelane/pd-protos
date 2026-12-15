-- Project Atom: where every laminate and finish went (PD, 28 Nov 2026: "run the split and make a carcass one decision").
-- Every finish line (Family & Variant: a raw core with its laminate, acrylic, membrane, PU or other finish pressed on) on
-- the R2P quote of each home that reached R2P in the 12 months to 28 Nov 2026, keyed as scripts/r2p.sql keys it (ss: its
-- series and shade, x: family, variant and code, id: its Nucleus ID), and classed by the panel it cuts, as
-- scripts/prelam-faces.sql classes prelam: outside (what a customer sees), inside (the carcass) or unclear. One line a key,
-- a side and a brand: brand^key^side^homes^quantity. IDs and amounts only.
WITH qs AS (SELECT 'HL' br, sc_quote_id, customer_id, stage, TRY_TO_DATE(LEFT(reached_date::string,10)) d FROM HDW.DATAMART.SCPRO_SKU_QUOTES_2 UNION ALL SELECT 'DC', sc_quote_id, customer_id, stage, TRY_TO_DATE(LEFT(reached_date::string,10)) FROM HDW.DATAMART.SCPRO_SKU_QUOTES_DC),
r2p AS (SELECT br, customer_id, MAX(d) r2p FROM qs WHERE stage='production_start' AND d > '2025-11-28' AND d <= '2026-11-28' GROUP BY 1,2),
rq AS (SELECT br, customer_id, sc_quote_id FROM (SELECT q.br, q.customer_id, q.sc_quote_id, ROW_NUMBER() OVER (PARTITION BY q.br, q.customer_id ORDER BY q.d DESC) k FROM qs q JOIN r2p r ON r.br=q.br AND r.customer_id=q.customer_id WHERE q.stage='production_start' AND q.d <= r.r2p) WHERE k=1),
l AS (
  SELECT c.br, c.customer_id, l.nucleus_id nid, NULLIF(TRIM(l.sku_name), '') sn, TRIM(l.family) fam, TRIM(l.variant) var, l.nucleus_name nn, LOWER(TRIM(l.part_description)) p, l.nucleus_qty q
    FROM HDW.DATAMART.SCPRO_SKU_QUOTES_LINES_2 l JOIN rq c ON c.br='HL' AND c.sc_quote_id=l.quote_id WHERE l.sku_type='Family & Variant'
  UNION ALL
  SELECT c.br, c.customer_id, l.nucleus_id, NULLIF(TRIM(l.sku_name), ''), TRIM(l.family), TRIM(l.variant), l.nucleus_name, LOWER(TRIM(l.part_description)), l.nucleus_qty
    FROM HDW.DATAMART.SCPRO_SKU_QUOTES_LINES_DC l JOIN rq c ON c.br='DC' AND c.sc_quote_id=l.quote_id WHERE l.sku_type='Family & Variant'),
k AS (SELECT br, customer_id, q,
    CASE WHEN sn IS NOT NULL THEN 'ss:' || nid || '|' || sn
         WHEN fam ILIKE '%acrylic%' OR fam ILIKE '%membrane%' OR fam ILIKE 'PU%' OR fam ILIKE '%floor to ceiling%' OR fam ILIKE '%alumin%' THEN 'x:' || fam || '|' || var || '|' || TRIM(SPLIT_PART(nn, '_', 5))
         ELSE 'id:Family & Variant|' || nid END mk,
    CASE
      WHEN REGEXP_INSTR(p, 'support|internal|for gola|tyrox|avantech|innotech|arcitech|matress|mattress|ripper|above shutter|panel (left |right )?shutter') > 0 THEN 'inside'
      WHEN REGEXP_INSTR(p, 'shutter|shutte|facia|fascia|faica|fcaia|facai|end panel|filler|skirting|head ?board|foot ?board|bed (side|front|back)|wall panel|expo panel|modesty|countertop|counter top|dummy (front )?panel|drawer dummy|^front|front panel|^df|oblique df') > 0 THEN 'outside'
      WHEN REGEXP_INSTR(p, '^(panel|12mm panel|fixed panel|dummy|tuck)$') > 0 THEN 'unclear'
      ELSE 'inside' END side FROM l),
g AS (SELECT br, mk, side, COUNT(DISTINCT customer_id) homes, ROUND(SUM(q), 1) qty FROM k GROUP BY 1, 2, 3 HAVING SUM(q) > 0)
SELECT COUNT(*) n, LISTAGG(br || '^' || mk || '^' || side || '^' || homes || '^' || qty, CHR(10)) WITHIN GROUP (ORDER BY br, mk, side) faces FROM g

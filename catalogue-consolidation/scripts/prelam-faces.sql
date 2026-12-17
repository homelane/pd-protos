-- Project Atom: where each prelam board went (PD, 28 Nov 2026: "Frosty White and Hazel Cambric are all colours that are
-- for the inners ... We need to separate the exterior-facing prelims"). Every line of a prelam board (Core Material whose
-- Nucleus name starts Prelam, PLPB or PL MFC) on the R2P quote of each home that reached R2P in the 12 months to 28 Nov
-- 2026, classed by the panel it cuts (the line's part description) as outside (what a customer sees: shutters, drawer
-- facias, end panels, fillers, skirting, bed heads and sides, wall panels, dummy fronts, modesty panels, counter tops),
-- inside (carcass sides, tops, bottoms, backs, shelves, partitions, rippers, supports, drawer boxes, internal drawers) or
-- unclear (a generic name such as "Panel"). One line a board, a side and a brand: brand|nucleus id|side|homes|quantity.
-- IDs and amounts only.
WITH qs AS (SELECT 'HL' br, sc_quote_id, customer_id, stage, TRY_TO_DATE(LEFT(reached_date::string,10)) d FROM HDW.DATAMART.SCPRO_SKU_QUOTES_2 UNION ALL SELECT 'DC', sc_quote_id, customer_id, stage, TRY_TO_DATE(LEFT(reached_date::string,10)) FROM HDW.DATAMART.SCPRO_SKU_QUOTES_DC),
r2p AS (SELECT br, customer_id, MAX(d) r2p FROM qs WHERE stage='production_start' AND d > '2025-11-28' AND d <= '2026-11-28' GROUP BY 1,2),
rq AS (SELECT br, customer_id, sc_quote_id FROM (SELECT q.br, q.customer_id, q.sc_quote_id, ROW_NUMBER() OVER (PARTITION BY q.br, q.customer_id ORDER BY q.d DESC) k FROM qs q JOIN r2p r ON r.br=q.br AND r.customer_id=q.customer_id WHERE q.stage='production_start' AND q.d <= r.r2p) WHERE k=1),
l AS (
  SELECT c.br, c.customer_id, l.nucleus_id nid, LOWER(TRIM(l.part_description)) p, l.nucleus_qty q FROM HDW.DATAMART.SCPRO_SKU_QUOTES_LINES_2 l JOIN rq c ON c.br='HL' AND c.sc_quote_id=l.quote_id
    WHERE l.sku_type='Core Material' AND (l.nucleus_name ILIKE 'Prelam%' OR l.nucleus_name ILIKE 'PLPB%' OR l.nucleus_name ILIKE 'PL MFC%')
  UNION ALL
  SELECT c.br, c.customer_id, l.nucleus_id, LOWER(TRIM(l.part_description)), l.nucleus_qty FROM HDW.DATAMART.SCPRO_SKU_QUOTES_LINES_DC l JOIN rq c ON c.br='DC' AND c.sc_quote_id=l.quote_id
    WHERE l.sku_type='Core Material' AND (l.nucleus_name ILIKE 'Prelam%' OR l.nucleus_name ILIKE 'PLPB%' OR l.nucleus_name ILIKE 'PL MFC%')),
s AS (SELECT br, customer_id, nid, q, CASE
    WHEN REGEXP_INSTR(p, 'support|internal|for gola|tyrox|avantech|innotech|arcitech|matress|mattress|ripper|above shutter|panel (left |right )?shutter') > 0 THEN 'inside'
    WHEN REGEXP_INSTR(p, 'shutter|shutte|facia|fascia|faica|fcaia|facai|end panel|filler|skirting|head ?board|foot ?board|bed (side|front|back)|wall panel|expo panel|modesty|countertop|counter top|dummy (front )?panel|drawer dummy|^front|front panel|^df|oblique df') > 0 THEN 'outside'
    WHEN REGEXP_INSTR(p, '^(panel|12mm panel|fixed panel|dummy|tuck)$') > 0 THEN 'unclear'
    ELSE 'inside' END side FROM l),
g AS (SELECT br, nid, side, COUNT(DISTINCT customer_id) homes, ROUND(SUM(q), 1) qty FROM s GROUP BY 1, 2, 3)
SELECT COUNT(*) n, LISTAGG(br || '|' || nid || '|' || side || '|' || homes || '|' || qty, ';') WITHIN GROUP (ORDER BY br, nid, side) rows FROM g

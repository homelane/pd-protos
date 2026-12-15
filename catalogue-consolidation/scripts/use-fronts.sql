-- Catalogue Consolidation: utilisation of acrylic, membrane, PU and floor-to-ceiling fronts, the agreed rule. These
-- lines carry no shade name: the shade's code is the fifth part of NUCLEUS_NAME ("HDHMR-OSL_Raw_18_OSL_MT 031_WHITE_4SEB"),
-- the finish type is FAMILY and the series VARIANT; they sit on "Family & Variant" and "Core Material" lines. Distinct
-- homes per brand: by finish type, series and code (x), by finish type and code (xc), by finish type (xf).
--   npm run import -- --fronts-use <saved result>
WITH qs AS (SELECT 'HL' br, sc_quote_id, customer_id, stage, TRY_TO_DATE(LEFT(reached_date::string,10)) d FROM HDW.DATAMART.SCPRO_SKU_QUOTES_2 UNION ALL SELECT 'DC', sc_quote_id, customer_id, stage, TRY_TO_DATE(LEFT(reached_date::string,10)) FROM HDW.DATAMART.SCPRO_SKU_QUOTES_DC),
r2p AS (SELECT br, customer_id, MAX(d) r2p FROM qs WHERE stage='production_start' AND d > '2025-11-28' AND d <= '2026-11-28' GROUP BY 1,2),
cand AS (SELECT q.br, q.customer_id, q.sc_quote_id, r.r2p, ROW_NUMBER() OVER (PARTITION BY q.br, q.customer_id ORDER BY q.d DESC) rn FROM qs q JOIN r2p r ON r.br=q.br AND r.customer_id=q.customer_id WHERE q.stage = 'production_start' AND q.d <= r.r2p),
chosen AS (SELECT br, customer_id, sc_quote_id, r2p FROM cand WHERE rn=1),
lines AS (
  SELECT c.br, c.customer_id, c.r2p, l.family fam, l.variant var, l.nucleus_name nn, l.part_description pd FROM HDW.DATAMART.SCPRO_SKU_QUOTES_LINES_2 l JOIN chosen c ON c.br='HL' AND c.sc_quote_id=l.quote_id WHERE l.sku_type IN ('Family & Variant','Core Material') AND (l.family ILIKE '%acrylic%' OR l.family ILIKE '%membrane%' OR l.family ILIKE 'PU%' OR l.family ILIKE '%floor to ceiling%' OR l.family ILIKE '%alumin%')
  UNION ALL SELECT c.br, c.customer_id, c.r2p, l.family, l.variant, l.nucleus_name, l.part_description FROM HDW.DATAMART.SCPRO_SKU_QUOTES_LINES_DC l JOIN chosen c ON c.br='DC' AND c.sc_quote_id=l.quote_id WHERE l.sku_type IN ('Family & Variant','Core Material') AND (l.family ILIKE '%acrylic%' OR l.family ILIKE '%membrane%' OR l.family ILIKE 'PU%' OR l.family ILIKE '%floor to ceiling%' OR l.family ILIKE '%alumin%')),
x AS (SELECT br, customer_id, r2p, TRIM(fam) fam, TRIM(var) var, TRIM(SPLIT_PART(nn, '_', 5)) code, (pd ILIKE '%shutter%' OR pd ILIKE '%facia%' OR pd ILIKE '%front%' OR pd ILIKE '%flap%') front FROM lines),
g AS (
  SELECT br, 'x' lvl, fam || '|' || var || '|' || code k, COUNT(DISTINCT customer_id) h, COUNT(DISTINCT IFF(front, customer_id, NULL)) hf, COUNT(DISTINCT IFF(r2p > '2026-05-28', customer_id, NULL)) h2 FROM x GROUP BY 1, 3
  UNION ALL SELECT br, 'xc', fam || '|' || code, COUNT(DISTINCT customer_id), COUNT(DISTINCT IFF(front, customer_id, NULL)), COUNT(DISTINCT IFF(r2p > '2026-05-28', customer_id, NULL)) FROM x GROUP BY 1, 3
  UNION ALL SELECT br, 'xf', fam, COUNT(DISTINCT customer_id), COUNT(DISTINCT IFF(front, customer_id, NULL)), COUNT(DISTINCT IFF(r2p > '2026-05-28', customer_id, NULL)) FROM x GROUP BY 1, 3)
SELECT COUNT(*) n, ARRAY_AGG(ARRAY_CONSTRUCT(br, lvl, k, h, hf, h2)) rows_, REPEAT('.', 90000) pad FROM g

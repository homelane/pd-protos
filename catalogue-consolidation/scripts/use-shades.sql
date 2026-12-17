-- Catalogue Consolidation: utilisation of laminates and other shades, the agreed rule (12 months of design finalisation
-- on R2P, both brands). On a quote line of type "Family & Variant", NUCLEUS_ID is the finish series and SKU_NAME the
-- shade as "<shade name>_<maker code>" (on 96% of HomeLane and 99% of DesignCafe lines). Distinct homes, per brand, at
-- four levels: a shade in its series (ss), a shade name across series (n), a maker code (c), a series (f); each also
-- counted on fronts only (shutters, drawer and flap fronts: what the customer sees). Counts only.
--   npm run import -- --shades-use <saved result>
WITH qs AS (SELECT 'HL' br, sc_quote_id, customer_id, stage, TRY_TO_DATE(LEFT(reached_date::string,10)) d FROM HDW.DATAMART.SCPRO_SKU_QUOTES_2 UNION ALL SELECT 'DC', sc_quote_id, customer_id, stage, TRY_TO_DATE(LEFT(reached_date::string,10)) FROM HDW.DATAMART.SCPRO_SKU_QUOTES_DC),
r2p AS (SELECT br, customer_id, MAX(d) r2p FROM qs WHERE stage='production_start' AND d > '2025-11-28' AND d <= '2026-11-28' GROUP BY 1,2),
cand AS (SELECT q.br, q.customer_id, q.sc_quote_id, r.r2p, ROW_NUMBER() OVER (PARTITION BY q.br, q.customer_id ORDER BY q.d DESC) rn FROM qs q JOIN r2p r ON r.br=q.br AND r.customer_id=q.customer_id WHERE q.stage = 'production_start' AND q.d <= r.r2p),
chosen AS (SELECT br, customer_id, sc_quote_id, r2p FROM cand WHERE rn=1),
lines AS (
  SELECT c.br, c.customer_id, c.r2p, l.nucleus_id::string nid, NULLIF(TRIM(l.sku_name),'') sn, l.part_description pd FROM HDW.DATAMART.SCPRO_SKU_QUOTES_LINES_2 l JOIN chosen c ON c.br='HL' AND c.sc_quote_id=l.quote_id WHERE l.sku_type='Family & Variant'
  UNION ALL SELECT c.br, c.customer_id, c.r2p, l.nucleus_id::string, NULLIF(TRIM(l.sku_name),''), l.part_description FROM HDW.DATAMART.SCPRO_SKU_QUOTES_LINES_DC l JOIN chosen c ON c.br='DC' AND c.sc_quote_id=l.quote_id WHERE l.sku_type='Family & Variant'),
x AS (SELECT br, customer_id, r2p, nid, sn, NULLIF(SUBSTR(sn, POSITION('_' IN sn) + 1), '') code, (pd ILIKE '%shutter%' OR pd ILIKE '%facia%' OR pd ILIKE '%front%' OR pd ILIKE '%flap%') front FROM lines WHERE sn IS NOT NULL),
g AS (
  SELECT br, 'ss' lvl, nid || '|' || sn k, COUNT(DISTINCT customer_id) h, COUNT(DISTINCT IFF(front, customer_id, NULL)) hf, COUNT(DISTINCT IFF(r2p > '2026-05-28', customer_id, NULL)) h2 FROM x GROUP BY 1, 3
  UNION ALL SELECT br, 'n', sn, COUNT(DISTINCT customer_id), COUNT(DISTINCT IFF(front, customer_id, NULL)), COUNT(DISTINCT IFF(r2p > '2026-05-28', customer_id, NULL)) FROM x GROUP BY 1, 3
  UNION ALL SELECT br, 'c', code, COUNT(DISTINCT customer_id), COUNT(DISTINCT IFF(front, customer_id, NULL)), COUNT(DISTINCT IFF(r2p > '2026-05-28', customer_id, NULL)) FROM x WHERE code IS NOT NULL GROUP BY 1, 3
  UNION ALL SELECT br, 'f', nid, COUNT(DISTINCT customer_id), COUNT(DISTINCT IFF(front, customer_id, NULL)), COUNT(DISTINCT IFF(r2p > '2026-05-28', customer_id, NULL)) FROM x GROUP BY 1, 3
  UNION ALL SELECT br, 'all', '', COUNT(DISTINCT customer_id), COUNT(DISTINCT IFF(front, customer_id, NULL)), COUNT(DISTINCT IFF(r2p > '2026-05-28', customer_id, NULL)) FROM x GROUP BY 1)
SELECT COUNT(*) n, ARRAY_AGG(ARRAY_CONSTRUCT(br, lvl, k, h, hf, h2)) rows_, REPEAT('.', 90000) pad FROM g

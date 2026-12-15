-- Catalogue Consolidation: utilisation, the agreed rule (PD, 28 Nov 2026: "12 months to R2P, each home on its R2P quote ...
-- both for DC and HL"). Every home that reached R2P (the production_start stage) in the 12 months to 28 Nov 2026,
-- counted once, on its R2P quote (the latest production_start quote on or before its R2P date; PD, 28 Nov 2026: R2P quotes only). For every part type and Nucleus
-- input ID on those quotes, and every handle: homes, and homes in each half of the year (for the trend). Counts only.
-- Run once per brand: HomeLane on SCPRO_SKU_QUOTES_2 / _LINES_2 (as written), DesignCafe on SCPRO_SKU_QUOTES_DC /
-- _LINES_DC (swap the two table names). Save each and pass them to: npm run import -- --use-hl <file> --use-dc <file>
-- The padding column only makes the connector save the result to a file.
WITH q AS (
  SELECT sc_quote_id, customer_id, stage, TRY_TO_DATE(LEFT(reached_date::string, 10)) AS d
  FROM HDW.DATAMART.SCPRO_SKU_QUOTES_2
),
r2p AS (
  SELECT customer_id, MAX(d) AS r2p FROM q
  WHERE stage = 'production_start' AND d > '2025-11-28' AND d <= '2026-11-28' GROUP BY 1
),
cand AS (
  SELECT q.customer_id, q.sc_quote_id, q.stage, r.r2p,
         ROW_NUMBER() OVER (PARTITION BY q.customer_id ORDER BY q.d DESC) AS rn
  FROM q JOIN r2p r ON r.customer_id = q.customer_id
  WHERE q.stage = 'production_start' AND q.d <= r.r2p
),
chosen AS (SELECT customer_id, sc_quote_id, r2p, stage FROM cand WHERE rn = 1),
lines AS (
  SELECT c.customer_id, c.r2p, l.sku_type, l.nucleus_id::string AS nid, NULLIF(l.handle_id::string, '') AS hid
  FROM HDW.DATAMART.SCPRO_SKU_QUOTES_LINES_2 l JOIN chosen c ON c.sc_quote_id = l.quote_id
),
agg AS (
  SELECT sku_type AS t, nid AS id, COUNT(DISTINCT customer_id) AS homes,
         COUNT(DISTINCT IFF(r2p > '2026-05-28', customer_id, NULL)) AS h2, COUNT(DISTINCT IFF(r2p <= '2026-05-28', customer_id, NULL)) AS h1
  FROM lines WHERE nid IS NOT NULL GROUP BY 1, 2
  UNION ALL
  SELECT 'Handle', hid, COUNT(DISTINCT customer_id), COUNT(DISTINCT IFF(r2p > '2026-05-28', customer_id, NULL)), COUNT(DISTINCT IFF(r2p <= '2026-05-28', customer_id, NULL))
  FROM lines WHERE hid IS NOT NULL GROUP BY 2
)
SELECT (SELECT COUNT(*) FROM chosen) AS homes,
       (SELECT COUNT(*) FROM chosen WHERE stage = 'design_finalized') AS on_df,
       (SELECT COUNT(*) FROM chosen WHERE r2p > '2026-05-28') AS homes_h2,
       ARRAY_AGG(ARRAY_CONSTRUCT(t, id, homes, h1, h2)) AS rows_,
       REPEAT('.', 90000) AS pad
FROM agg

-- Project Atom: each R2P home's facts beside its quote (PD, 30 Nov 2026: "the number of homes that were R2P, HomeLane,
-- DesignCafe. What is the distribution city-wise? ... from an overall order value standpoint? What is the smallest order?
-- What is the largest order?"). The same homes and R2P quote as scripts/quotes-store.sql, one row each:
--   br^customer_id^quote_id^showroom^price version^city^city source^bhk^floor plan^project price^core quote^HDS quote^
--   woodwork+accessories before discount^after discount^woodwork after^accessories after^DC order value^DC modular^DC site^DC region
-- City, BHK, floor plan and the quote values: the module-usage tables (SC_PRO_CATEGORY_DATA, _DC) on the R2P quote, else
-- on the customer's latest quote there; HomeLane's modular value before and after discount: CATEGORY_WW_AND_ACC on the R2P
-- quote; DesignCafe's: its handover data (current order value, modular and site service amounts, lead region). IDs and
-- amounts only; no names, emails or contact. Compressed (ZSTD), base64, in pages of 240,000 characters tagged
-- 'hf:1@<start>', with the head row 'hf:head'.
WITH qs AS (SELECT 'HL' br, sc_quote_id, customer_id, stage, showroom, price_version, TRY_TO_DATE(LEFT(reached_date::string,10)) d FROM HDW.DATAMART.SCPRO_SKU_QUOTES_2 UNION ALL SELECT 'DC', sc_quote_id, customer_id, stage, showroom, price_version, TRY_TO_DATE(LEFT(reached_date::string,10)) FROM HDW.DATAMART.SCPRO_SKU_QUOTES_DC),
r2p AS (SELECT br, customer_id, MAX(d) r2p FROM qs WHERE stage='production_start' AND d > '2025-11-28' AND d <= '2026-11-28' GROUP BY 1,2),
rq AS (SELECT * FROM (SELECT q.*, ROW_NUMBER() OVER (PARTITION BY q.br, q.customer_id ORDER BY q.d DESC, q.sc_quote_id DESC) k FROM qs q JOIN r2p r ON r.br=q.br AND r.customer_id=q.customer_id WHERE q.stage='production_start' AND q.d <= r.r2p) WHERE k=1),
cat AS (
  SELECT 'HL' br, quote_id::string q, customer_id::string c, MAX(TRY_TO_DATE(LEFT(reached_date::string, 10))) d, ANY_VALUE(installation_city) city, ANY_VALUE(property_config) bhk, ANY_VALUE(floor_plan_size) fps, MAX(projectprice) pp, MAX(core_quote_value) core, MAX(hds_quote_value) hds FROM HDW.DATAMART.SC_PRO_CATEGORY_DATA GROUP BY 1, 2, 3
  UNION ALL
  SELECT 'DC', quote_id::string, customer_id::string, MAX(TRY_TO_DATE(LEFT(reached_date::string, 10))), ANY_VALUE(installation_city), ANY_VALUE(property_config), ANY_VALUE(floor_plan_size), MAX(projectprice), MAX(core_quote_value), MAX(hds_quote_value) FROM HDW.DATAMART.SC_PRO_CATEGORY_DATA_DC GROUP BY 1, 2, 3),
byq AS (SELECT * FROM cat),
byc AS (SELECT * FROM (SELECT cat.*, ROW_NUMBER() OVER (PARTITION BY br, c ORDER BY d DESC NULLS LAST, q DESC) k FROM cat WHERE city IS NOT NULL) WHERE k = 1),
ww AS (SELECT quote_id::string q, MAX(total_pre_discount) pre, MAX(total_post_discount) post, MAX(woodwork_post_discount) wpost, MAX(accessory_post_discount) apost FROM HDW.DATAMART.CATEGORY_WW_AND_ACC GROUP BY 1),
dc AS (SELECT customer_id::string c, MAX(current_order_value) cov, MAX(cv_modular_amount) modular, MAX(cv_site_service) site, ANY_VALUE(lead_region) region FROM HDW.DATAMART.DC_LEAD_CATEGORY_HANDOVER_DATA WHERE customer_id IS NOT NULL GROUP BY 1),
h AS (
  SELECT rq.br, rq.customer_id, rq.sc_quote_id, rq.showroom, rq.price_version,
    COALESCE(q.city, c.city) city, IFF(q.city IS NOT NULL, 'quote', IFF(c.city IS NOT NULL, 'customer', '')) city_src,
    COALESCE(q.bhk, c.bhk) bhk, COALESCE(q.fps, c.fps) fps, q.pp, q.core, q.hds,
    ww.pre, ww.post, ww.wpost, ww.apost, dc.cov, dc.modular, dc.site, dc.region
  FROM rq LEFT JOIN byq q ON q.br = rq.br AND q.q = rq.sc_quote_id::string
    LEFT JOIN byc c ON c.br = rq.br AND c.c = rq.customer_id::string
    LEFT JOIN ww ON rq.br = 'HL' AND ww.q = rq.sc_quote_id::string
    LEFT JOIN dc ON rq.br = 'DC' AND dc.c = rq.customer_id::string),
t AS (SELECT LISTAGG(CONCAT_WS('^', br, customer_id, sc_quote_id, REPLACE(COALESCE(showroom, ''), '^', ' '), REPLACE(COALESCE(price_version, ''), '^', ' '), REPLACE(COALESCE(city, ''), '^', ' '), city_src, REPLACE(COALESCE(bhk, ''), '^', ' '), REPLACE(COALESCE(fps::string, ''), '^', ' '),
    COALESCE(ROUND(pp, 2)::string, ''), COALESCE(ROUND(core, 2)::string, ''), COALESCE(ROUND(hds, 2)::string, ''), COALESCE(ROUND(pre, 2)::string, ''), COALESCE(ROUND(post, 2)::string, ''), COALESCE(ROUND(wpost, 2)::string, ''), COALESCE(ROUND(apost, 2)::string, ''),
    COALESCE(ROUND(cov, 2)::string, ''), COALESCE(ROUND(modular, 2)::string, ''), COALESCE(ROUND(site, 2)::string, ''), REPLACE(COALESCE(region, ''), '^', ' ')), '\n') WITHIN GROUP (ORDER BY br, customer_id) raw, COUNT(*) n,
    COUNT_IF(city <> '') with_city, COUNT_IF(pp IS NOT NULL) with_pp, COUNT_IF(post IS NOT NULL) with_post, COUNT_IF(cov IS NOT NULL) with_cov FROM h),
z AS (SELECT n, with_city, with_pp, with_post, with_cov, LENGTH(raw) raw_len, BASE64_ENCODE(COMPRESS(raw, 'ZSTD(19)')) b64 FROM t),
pg AS (SELECT z.*, LENGTH(z.b64) len, s.seq, SUBSTR(z.b64, (s.seq - 1) * 240000 + 1, 240000) txt FROM z JOIN (SELECT SEQ4() + 1 seq FROM TABLE(GENERATOR(ROWCOUNT => 20))) s ON (s.seq - 1) * 240000 < LENGTH(z.b64))
SELECT 'hf:head' tag, 0 len, (SELECT OBJECT_CONSTRUCT('n', n, 'withCity', with_city, 'withProjectPrice', with_pp, 'withHlValue', with_post, 'withDcValue', with_cov, 'raw', raw_len, 'len', LENGTH(b64))::string FROM z) txt
UNION ALL SELECT 'hf:1@' || ((seq - 1) * 240000 + 1), len, txt FROM pg
ORDER BY 1

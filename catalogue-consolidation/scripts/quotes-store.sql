-- Project Atom: the year's quotes, stored on this Mac (PD, 30 Nov 2026: "pull the exact dump of quotes from Snowflake
-- and store it in our system so that we can apply different analytics or cuts seamlessly ... 1 year only").
-- Every home that reached R2P in the 12 months to 28 Nov 2026, on its R2P quote (the latest production_start quote on or
-- before its R2P date), as in scripts/cube.sql, at module level:
--   homes     hid^br^customer_id^quote_id^r2p^lines^sp^base
--   keys      kid^br^cls^mk                       (the element keys of scripts/r2p.sql and cube.sql, processing included)
--   modules   module_id^name^description^construction type^construction description   (one row per Nucleus module)
--   inst      hid^iid^module_id^dimension^room type^room name^category^subcategory^position^construction id^verticality^lines^sp^kids
--             (one row per module in a home; kids: the boards, finishes, handle, accessories, glass, legs and profiles it
--             carries, as key ids; its hardware and edge bands are in the home's elements)
--   hk        hid^kid^qty^base^sp                 (each home's quantity and value of every element, processing included)
-- base is quantity x Nucleus base price; sp is Nucleus selling price before the quote's discount. IDs and amounts only.
-- Each part is cut into chunks of homes, each chunk compressed (ZSTD) and base64-encoded, and the text sliced into pages
-- of 240,000 characters: one row per page, tagged 'qs:<part>:<chunk>@<start>'. The head row ('qs:head') carries every
-- count and total the saver checks against. Run once; the pages are then read over RESULT_SCAN by tag, saved, and joined
-- by scripts/quotes-save.mjs into .data/quotes. Two production_start quotes on the same day: the later quote id, so every
-- pass picks the same one (the first run, 30 Nov 2026, left the tie open: 12 lines of 24.6 million moved between passes).
WITH qs AS (SELECT 'HL' br, sc_quote_id, customer_id, stage, TRY_TO_DATE(LEFT(reached_date::string,10)) d FROM HDW.DATAMART.SCPRO_SKU_QUOTES_2 UNION ALL SELECT 'DC', sc_quote_id, customer_id, stage, TRY_TO_DATE(LEFT(reached_date::string,10)) FROM HDW.DATAMART.SCPRO_SKU_QUOTES_DC),
r2p AS (SELECT br, customer_id, MAX(d) r2p FROM qs WHERE stage='production_start' AND d > '2025-11-28' AND d <= '2026-11-28' GROUP BY 1,2),
rq AS (SELECT br, customer_id, sc_quote_id, r2p FROM (SELECT q.br, q.customer_id, q.sc_quote_id, r.r2p, ROW_NUMBER() OVER (PARTITION BY q.br, q.customer_id ORDER BY q.d DESC, q.sc_quote_id DESC) k FROM qs q JOIN r2p r ON r.br=q.br AND r.customer_id=q.customer_id WHERE q.stage='production_start' AND q.d <= r.r2p) WHERE k=1),
homes AS (SELECT br, customer_id, sc_quote_id, r2p, ROW_NUMBER() OVER (ORDER BY br, customer_id) hid FROM rq),
l0 AS (
  SELECT h.hid, h.br, l.module_object_id, l.module_id, l.module_name, l.module_description, l.module_dimension, l.room_type, l.room_name, l.category, l.subcategory, l.module_position, l.construction_type_id, l.construction_type, l.construction_description, l.verticality,
    l.sku_type, l.part_description pd, l.nucleus_id nid, l.nucleus_qty q, l.nucleus_bsp bsp, l.nucleus_sp sp, NULLIF(TRIM(l.sku_name), '') sn, NULLIF(l.handle_id::string, '') hdl, TRIM(l.family) fam, TRIM(l.variant) var, l.nucleus_name nn
  FROM HDW.DATAMART.SCPRO_SKU_QUOTES_LINES_2 l JOIN homes h ON h.br='HL' AND h.sc_quote_id=l.quote_id
  UNION ALL
  SELECT h.hid, h.br, l.module_object_id, l.module_id, l.module_name, l.module_description, l.module_dimension, l.room_type, l.room_name, l.category, l.subcategory, l.module_position, l.construction_type_id, l.construction_type, l.construction_description, l.verticality,
    l.sku_type, l.part_description, l.nucleus_id, l.nucleus_qty, l.nucleus_bsp, l.nucleus_sp, NULLIF(TRIM(l.sku_name), ''), NULLIF(l.handle_id::string, ''), TRIM(l.family), TRIM(l.variant), l.nucleus_name
  FROM HDW.DATAMART.SCPRO_SKU_QUOTES_LINES_DC l JOIN homes h ON h.br='DC' AND h.sc_quote_id=l.quote_id),
l AS (SELECT l0.*,
  CASE WHEN pd ILIKE 'Proc%' THEN 'processing' WHEN sku_type = 'Core Material' THEN 'board' WHEN sku_type = 'Family & Variant' THEN 'finish'
       WHEN sku_type = 'Edgeband' THEN 'edge' WHEN sku_type = 'Hardware' AND pd ILIKE 'Handle%' AND hdl IS NOT NULL THEN 'handle'
       WHEN nid IS NULL THEN 'other' WHEN LEFT(nid::string, 2) = '25' THEN 'hardware' WHEN LEFT(nid::string, 2) = '24' THEN 'accessory'
       WHEN LEFT(nid::string, 2) = '28' THEN 'glass' WHEN LEFT(nid::string, 2) = '27' THEN 'legs' WHEN LEFT(nid::string, 2) = '22' THEN 'profile' ELSE 'other' END cls,
  CASE WHEN pd ILIKE 'Proc%' THEN 'pd:' || TRIM(pd)
       WHEN sku_type = 'Family & Variant' AND sn IS NOT NULL THEN 'ss:' || nid || '|' || sn
       WHEN sku_type = 'Family & Variant' AND (fam ILIKE '%acrylic%' OR fam ILIKE '%membrane%' OR fam ILIKE 'PU%' OR fam ILIKE '%floor to ceiling%' OR fam ILIKE '%alumin%') THEN 'x:' || fam || '|' || var || '|' || TRIM(SPLIT_PART(nn, '_', 5))
       WHEN sku_type = 'Hardware' AND pd ILIKE 'Handle%' AND hdl IS NOT NULL THEN 'h:' || hdl
       WHEN nid IS NOT NULL THEN 'id:' || sku_type || '|' || nid
       ELSE 'pd:' || COALESCE(TRIM(pd), '') END mk FROM l0),
kd AS (SELECT br, mk, ANY_VALUE(cls) cls, ROW_NUMBER() OVER (ORDER BY br, mk) kid FROM l GROUP BY br, mk),
inst AS (SELECT hid, module_object_id, ROW_NUMBER() OVER (PARTITION BY hid ORDER BY module_object_id) iid,
  ANY_VALUE(module_id) module_id, ANY_VALUE(module_dimension) dim, ANY_VALUE(room_type) rt, ANY_VALUE(room_name) rn, ANY_VALUE(category) cat, ANY_VALUE(subcategory) sub, ANY_VALUE(module_position) pos, ANY_VALUE(construction_type_id) ct, ANY_VALUE(verticality) vert,
  COUNT(*) n, ROUND(SUM(sp), 2) sp, COUNT(DISTINCT module_id) + COUNT(DISTINCT module_dimension) + COUNT(DISTINCT room_name) + COUNT(DISTINCT category) - 4 mixed
  FROM l GROUP BY hid, module_object_id),
mods AS (SELECT module_id, ANY_VALUE(module_name) nm, ANY_VALUE(module_description) ds, ANY_VALUE(construction_type) ctype, ANY_VALUE(construction_description) cdesc FROM l WHERE module_id IS NOT NULL GROUP BY 1),
lk AS (SELECT l.hid, i.iid, k.kid, l.q, l.bsp, l.sp FROM l JOIN kd k ON k.br = l.br AND k.mk = l.mk JOIN inst i ON i.hid = l.hid AND i.module_object_id IS NOT DISTINCT FROM l.module_object_id),
hk AS (SELECT hid, kid, ROUND(SUM(q), 4) q, ROUND(SUM(q * bsp), 2) b, ROUND(SUM(sp), 2) s FROM lk GROUP BY 1, 2),
imk AS (SELECT hid, iid, LISTAGG(kid, ',') WITHIN GROUP (ORDER BY kid) kids, COUNT(*) n FROM (SELECT DISTINCT lk.hid, lk.iid, lk.kid FROM lk JOIN kd ON kd.kid = lk.kid WHERE kd.cls IN ('board', 'finish', 'handle', 'accessory', 'glass', 'legs', 'profile')) GROUP BY 1, 2),
hs AS (SELECT hid, COUNT(*) n, ROUND(SUM(sp), 2) s, ROUND(SUM(q * bsp), 2) b FROM l GROUP BY 1),
txt AS (
  SELECT 'homes' part, 1 c, LISTAGG(CONCAT_WS('^', h.hid, h.br, h.customer_id, h.sc_quote_id, COALESCE(h.r2p::string, ''), COALESCE(hs.n, 0), COALESCE(hs.s, 0), COALESCE(hs.b, 0)), '\n') WITHIN GROUP (ORDER BY h.hid) raw, COUNT(*) n FROM homes h LEFT JOIN hs ON hs.hid = h.hid
  UNION ALL SELECT 'keys', 1, LISTAGG(CONCAT_WS('^', kid, br, cls, REPLACE(REPLACE(mk, '^', ' '), '\n', ' ')), '\n') WITHIN GROUP (ORDER BY kid), COUNT(*) FROM kd
  UNION ALL SELECT 'modules', 1, LISTAGG(CONCAT_WS('^', module_id, REPLACE(REPLACE(COALESCE(nm, ''), '^', ' '), '\n', ' '), REPLACE(REPLACE(COALESCE(ds, ''), '^', ' '), '\n', ' '), REPLACE(REPLACE(COALESCE(ctype, ''), '^', ' '), '\n', ' '), REPLACE(REPLACE(COALESCE(cdesc, ''), '^', ' '), '\n', ' ')), '\n') WITHIN GROUP (ORDER BY module_id), COUNT(*) FROM mods
  UNION ALL SELECT 'inst', CEIL(i.hid / 2600), LISTAGG(CONCAT_WS('^', i.hid, i.iid, COALESCE(module_id::string, ''), COALESCE(dim, ''), REPLACE(REPLACE(COALESCE(rt, ''), '^', ' '), '\n', ' '), REPLACE(REPLACE(COALESCE(rn, ''), '^', ' '), '\n', ' '), COALESCE(cat, ''), COALESCE(sub, ''), REPLACE(REPLACE(COALESCE(pos, ''), '^', ' '), '\n', ' '), COALESCE(ct, ''), COALESCE(vert, ''), i.n, i.sp, COALESCE(m.kids, '')), '\n') WITHIN GROUP (ORDER BY i.hid, i.iid), COUNT(*) FROM inst i LEFT JOIN imk m ON m.hid = i.hid AND m.iid = i.iid GROUP BY 2
  UNION ALL SELECT 'hk', CEIL(hid / 2600), LISTAGG(CONCAT_WS('^', hid, kid, q, b, s), '\n') WITHIN GROUP (ORDER BY hid, kid), COUNT(*) FROM hk GROUP BY 2),
z AS (SELECT part, c, n, LENGTH(raw) raw_len, BASE64_ENCODE(COMPRESS(raw, 'ZSTD(19)')) b64 FROM txt),
pg AS (SELECT z.part, z.c, z.n, z.raw_len, LENGTH(z.b64) len, s.seq, SUBSTR(z.b64, (s.seq - 1) * 240000 + 1, 240000) txt FROM z JOIN (SELECT SEQ4() + 1 seq FROM TABLE(GENERATOR(ROWCOUNT => 400))) s ON (s.seq - 1) * 240000 < LENGTH(z.b64)),
head AS (SELECT OBJECT_CONSTRUCT(
  'homes', (SELECT OBJECT_AGG(br, n::variant) FROM (SELECT br, COUNT(*) n FROM homes GROUP BY 1)),
  'lines', (SELECT OBJECT_AGG(br, n::variant) FROM (SELECT br, COUNT(*) n FROM l GROUP BY 1)),
  'sp', (SELECT OBJECT_AGG(br, s::variant) FROM (SELECT br, ROUND(SUM(sp), 2) s FROM l GROUP BY 1)),
  'base', (SELECT OBJECT_AGG(br, s::variant) FROM (SELECT br, ROUND(SUM(q * bsp), 2) s FROM l GROUP BY 1)),
  'inst', (SELECT COUNT(*) FROM inst), 'instMixed', (SELECT SUM(IFF(mixed > 0, 1, 0)) FROM inst), 'keys', (SELECT COUNT(*) FROM kd), 'modules', (SELECT COUNT(*) FROM mods), 'hk', (SELECT COUNT(*) FROM hk), 'instKids', (SELECT SUM(n) FROM imk), 'hkSp', (SELECT ROUND(SUM(s), 2) FROM hk), 'hkQ', (SELECT ROUND(SUM(q), 2) FROM hk), 'instSp', (SELECT ROUND(SUM(sp), 2) FROM inst),
  'chunks', (SELECT ARRAY_AGG(OBJECT_CONSTRUCT('part', part, 'c', c, 'n', n, 'raw', raw_len, 'len', len, 'pages', CEIL(len / 240000))) WITHIN GROUP (ORDER BY part, c) FROM (SELECT part, c, ANY_VALUE(n) n, ANY_VALUE(raw_len) raw_len, ANY_VALUE(len) len FROM pg GROUP BY 1, 2))) h)
SELECT 'qs:head' tag, 0 len, (SELECT h::string FROM head) txt
UNION ALL SELECT 'qs:' || part || ':' || c || '@' || ((seq - 1) * 240000 + 1), len, txt FROM pg
ORDER BY 1

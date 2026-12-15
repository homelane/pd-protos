-- Catalogue Consolidation: modules on quotes, the agreed rule (12 months to R2P, each home on its R2P quote, both brands;
-- PD, 28 Nov 2026: step 2, "map every single piece of the module and also track the RM codes"). Every quote line is
-- Nucleus's own bill for one module instance (MODULE_OBJECT_ID): each panel's core, laminate and edge band, each
-- hardware part, with quantity, base price (BSP), markup and selling price (SP). Each line goes to a layer
-- (src/layers.mjs holds the same rules):
--   box (sides, bottom, back, top or its rails, joinery, legs, skirting), inner (shelves, partitions, blind panels, shelf
--   fittings, hanging rails), accessory (pull-outs, baskets, corner units, inserts, lights), drawer (drawer box parts,
--   channels, drawer systems), drawer front (the facias), front (shutters, flaps, hinges, handles, handleless profiles,
--   sliding and folding door systems), filler, service.
-- A set is a list of quote categories, each without its brand mark: a category's "D-" (Doowup) and "-DC" or "-QP" are
-- dropped, and Storio counts as Wardrobe. All three sets in one run, the set (st) a column:
--   loop 2.1 kitchen units: 'Kitchen'
--   loop 2.2 wardrobes, lofts and storage: 'Wardrobe', 'Loft', 'Storage'
-- One row a module: homes, homes in the second half (trend), pieces, rupees (SP and cost = qty x BSP) by layer and line
-- type, the sizes chosen most, its fronts' shades (series | "name_maker code", the laminate list's key) by homes, the
-- homes of its category and brand, and its category (the one most of its lines carry).
-- Counts and amounts only, no customer data. The result is large, so the connector saves it to a file.
SELECT n, homes, cats, LENGTH(t) len, t FROM (
WITH qs AS (SELECT 'HL' br, sc_quote_id, customer_id, stage, TRY_TO_DATE(LEFT(reached_date::string,10)) d FROM HDW.DATAMART.SCPRO_SKU_QUOTES_2 UNION ALL SELECT 'DC', sc_quote_id, customer_id, stage, TRY_TO_DATE(LEFT(reached_date::string,10)) FROM HDW.DATAMART.SCPRO_SKU_QUOTES_DC),
r2p AS (SELECT br, customer_id, MAX(d) r2p FROM qs WHERE stage='production_start' AND d > '2025-11-28' AND d <= '2026-11-28' GROUP BY 1,2),
cand AS (SELECT q.br, q.customer_id, q.sc_quote_id, r.r2p, ROW_NUMBER() OVER (PARTITION BY q.br, q.customer_id ORDER BY q.d DESC) rn FROM qs q JOIN r2p r ON r.br=q.br AND r.customer_id=q.customer_id WHERE q.stage = 'production_start' AND q.d <= r.r2p),
chosen AS (SELECT br, customer_id, sc_quote_id, r2p FROM cand WHERE rn=1),
raw AS (
  SELECT *, CASE WHEN cat = 'Kitchen' THEN 'kitchen' WHEN cat IN ('Wardrobe', 'Loft', 'Storage') THEN 'wardrobes' WHEN cat IN ('Miscelleneous', 'Accent Furniture', 'Space Savers', 'Parna', 'Tula') THEN 'other' END st FROM (
    SELECT c.br, c.customer_id, c.r2p, l.quote_id, l.module_object_id, l.module_id, l.module_name, l.module_dimension, l.sku_type, l.part_description pd, l.nucleus_id, l.sku_name, l.nucleus_qty q, l.nucleus_bsp bsp, l.nucleus_sp sp,
      DECODE(REGEXP_REPLACE(REGEXP_REPLACE(l.category, '^D-', ''), '-(DC|QP)$', ''), 'Storio', 'Wardrobe', REGEXP_REPLACE(REGEXP_REPLACE(l.category, '^D-', ''), '-(DC|QP)$', '')) cat
    FROM HDW.DATAMART.SCPRO_SKU_QUOTES_LINES_2 l JOIN chosen c ON c.br='HL' AND c.sc_quote_id=l.quote_id
    UNION ALL
    SELECT c.br, c.customer_id, c.r2p, l.quote_id, l.module_object_id, l.module_id, l.module_name, l.module_dimension, l.sku_type, l.part_description, l.nucleus_id, l.sku_name, l.nucleus_qty, l.nucleus_bsp, l.nucleus_sp,
      DECODE(REGEXP_REPLACE(REGEXP_REPLACE(l.category, '^D-', ''), '-(DC|QP)$', ''), 'Storio', 'Wardrobe', REGEXP_REPLACE(REGEXP_REPLACE(l.category, '^D-', ''), '-(DC|QP)$', '')) cat
    FROM HDW.DATAMART.SCPRO_SKU_QUOTES_LINES_DC l JOIN chosen c ON c.br='DC' AND c.sc_quote_id=l.quote_id)
  WHERE cat IN ('Kitchen', 'Wardrobe', 'Loft', 'Storage', 'Miscelleneous', 'Accent Furniture', 'Space Savers', 'Parna', 'Tula')),
x AS (
  SELECT *, quote_id || '|' || module_object_id piece,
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
      ELSE 'box' END layer
  FROM raw),
m AS (SELECT st, br, module_id, ANY_VALUE(module_name) nm, MODE(cat) cat, COUNT(DISTINCT customer_id) homes, COUNT(DISTINCT IFF(r2p > '2026-05-28', customer_id, NULL)) h2, COUNT(DISTINCT piece) pieces FROM x GROUP BY 1, 2, 3),
ly AS (SELECT st, br, module_id, LISTAGG(layer || ':' || sku_type || ':' || ROUND(s, 0) || ':' || ROUND(c, 0) || ':' || ROUND(qq, 1), ';') a FROM (SELECT st, br, module_id, layer, sku_type, SUM(sp) s, SUM(q * bsp) c, SUM(q) qq FROM x GROUP BY 1, 2, 3, 4, 5) GROUP BY 1, 2, 3),
sz AS (SELECT st, br, module_id, LISTAGG(module_dimension || ':' || n, ';') WITHIN GROUP (ORDER BY n DESC) a FROM (SELECT st, br, module_id, module_dimension, COUNT(DISTINCT piece) n FROM x GROUP BY 1, 2, 3, 4 QUALIFY ROW_NUMBER() OVER (PARTITION BY st, br, module_id ORDER BY n DESC) <= 6) GROUP BY 1, 2, 3),
sh AS (SELECT st, br, module_id, LISTAGG(k || '~' || h, ';') WITHIN GROUP (ORDER BY h DESC) a FROM (SELECT st, br, module_id, nucleus_id || '|' || TRIM(sku_name) k, COUNT(DISTINCT customer_id) h FROM x WHERE sku_type = 'Family & Variant' AND layer IN ('front', 'drawer front') AND NULLIF(TRIM(sku_name), '') IS NOT NULL GROUP BY 1, 2, 3, 4 QUALIFY ROW_NUMBER() OVER (PARTITION BY st, br, module_id ORDER BY h DESC) <= 8) GROUP BY 1, 2, 3),
hm AS (SELECT st, br, cat, COUNT(DISTINCT customer_id) homes FROM x GROUP BY 1, 2, 3),
hb AS (SELECT st, br, COUNT(DISTINCT customer_id) homes FROM x GROUP BY 1, 2)
SELECT COUNT(*) n, (SELECT LISTAGG(st || ':' || br || '=' || homes, ',') FROM hb) homes, (SELECT LISTAGG(st || ':' || br || ':' || cat || '=' || homes, ',') FROM hm) cats,
  LISTAGG(m.st || '^' || m.br || '^' || m.module_id || '^' || REPLACE(m.nm, '^', ' ') || '^' || m.homes || '^' || m.h2 || '^' || m.pieces || '^' || hm.homes || '^' || COALESCE(ly.a, '') || '^' || COALESCE(sz.a, '') || '^' || COALESCE(sh.a, '') || '^' || m.cat, '\n') WITHIN GROUP (ORDER BY m.st, m.br, m.homes DESC) t
FROM m JOIN hm ON hm.st = m.st AND hm.br = m.br AND hm.cat = m.cat LEFT JOIN ly ON ly.st = m.st AND ly.br = m.br AND ly.module_id = m.module_id LEFT JOIN sz ON sz.st = m.st AND sz.br = m.br AND sz.module_id = m.module_id LEFT JOIN sh ON sh.st = m.st AND sh.br = m.br AND sh.module_id = m.module_id
)

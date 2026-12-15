-- Catalogue Consolidation: SAP's code and description list (PD, 28 Nov 2026: step 1 of the catalogue baseline).
-- Run through the Snowflake connector; save the result and pass it to: npm run import -- --sap <saved file>
-- One row per HomeLane SAP code (RM10..., SV10..., TR10...): its description, SAP's category and sub-category, its
-- purchasing groups and its consumption in the last 90 days across locations. No stock quantity or value is taken: the
-- stock clearance is a separate exercise. DesignCafe's codes (RM000...) are not in these views.
-- The padding column only makes the connector save the result to a file.
WITH inv AS (
  SELECT sku_code AS code, ANY_VALUE(sku_description) AS descr,
         LISTAGG(DISTINCT NULLIF(purchasing_group, ''), '/') AS pgroup,
         SUM(COALESCE(last_90_days_consumption, 0)) AS c90,
         COUNT(DISTINCT location) AS locations
  FROM HDW.UTILS.INVENTORY_VIEW
  WHERE sku_code LIKE 'RM10%' OR sku_code LIKE 'SV10%' OR sku_code LIKE 'TR10%'
  GROUP BY 1
),
cat AS (
  SELECT material AS code, ANY_VALUE(category) AS category, ANY_VALUE(sub_category) AS sub_category, ANY_VALUE(material_description) AS descr2
  FROM HDW.UTILS.V_SAP360_INVENTORY GROUP BY 1
),
j AS (
  SELECT COALESCE(inv.code, cat.code) AS code, COALESCE(inv.descr, cat.descr2) AS descr, cat.category, cat.sub_category,
         inv.pgroup, inv.c90, inv.locations
  FROM inv FULL OUTER JOIN cat ON cat.code = inv.code
)
SELECT COUNT(*) AS n,
       ARRAY_AGG(ARRAY_CONSTRUCT(code, COALESCE(descr, ''), COALESCE(category, ''), COALESCE(sub_category, ''), COALESCE(pgroup, ''), COALESCE(c90, 0), COALESCE(locations, 0))) AS rows_,
       REPEAT('.', 90000) AS pad
FROM j

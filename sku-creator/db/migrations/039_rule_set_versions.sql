-- The rule set a version passed (PD, 20 Oct 2026: version the rules). The system check runs the rulebook when a version
-- is sent for Category check and again when it is approved; each records the rule set it ran (core rules/ruleset.ts,
-- "2026-10-20.c588bc2e": the date of its latest change and its fingerprint), so a check from before a rule change can
-- be told from one after.
alter table sku_version add column if not exists submitted_rules text;
alter table sku_version add column if not exists published_rules text;

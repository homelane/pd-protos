-- The rule set a catalogue release went out under (PD, 20 Oct 2026: version the rules). A SpaceCraft home keeps the
-- release it was priced on, so its release says which rule set its units passed.
alter table catalogue_release add column if not exists rules text;

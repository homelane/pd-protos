// SAP into V2 (PD, 8 Nov 2026: "SAP is the procurement input ... a pipeline from where we can update the master list from
// SAP"): an extract staged (S0), every row decided by a rule (S1), each material matched to the cost it prices (S2), the
// buying prices as cost rows for New (S3), and each extract against the last (S4). The plan is docs/sap-ingest.md.
export { FIELDS, fieldOf, kindOf, parseDelimited, sapCode, sapDate, sapNumber, type Kind } from './read.ts';
export { COLUMNS, PRIVATE_COLUMN, openStage, stage, type Manifest, type StagedFile } from './stage.ts';
export { SAP_RULES, UNIT, decide, tidyUnit, type Case, type Material, type MaterialKind, type Price, type SapConfig } from './rules.ts';
export { FIXING, WORDS, crosswalk, seedFromRm, type CostKey, type Known, type Match, type NucleusCode } from './crosswalk.ts';
export { KIT, costRows, inUnit, keyPrices, type KeyPrice, type UnitCase } from './prices.ts';
export { diffDecisions, type WatchSummary } from './watch.ts';

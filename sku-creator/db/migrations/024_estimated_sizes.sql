-- Sizes estimated from a photo (PD, 12 Oct 2026): a value Claude estimates from a photo, against something of known
-- size in it, is recorded as 'estimated' (added here, used in 025).
alter type evidence_method add value if not exists 'estimated';

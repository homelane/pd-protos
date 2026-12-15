-- BWP plywood (IS 303:2024 BWP, or IS 710 marine) for wet zones: a sink or vanity unit's carcass is BWP, a must-have
-- (PD, 19 Oct 2026; standards on record, packages/core/src/standards.ts, rule std.wet-zone).
insert into material (code, name, family) values ('bwp-plywood', 'BWP Plywood', 'board') on conflict (code) do nothing;

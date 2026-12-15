# What this public copy leaves out

- No Claude key; it is read from `~/.protos/claude.env` on your own machine.
- `seed/society.json`: every money field (design totals, GST, fees, room and unit prices) is null. `npm run predesign` makes them again with SpaceCraft's engine.
- `seed/home.json` and `scripts/build-seed.mjs`: the synthetic home's order value, payment amounts and quote figures in its timeline are removed.
- The family, team and society are invented.
- The HomeLane renders in `public/samples/` are HomeLane's own pictures.

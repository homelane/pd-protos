# @v2/geometry: where it came from

A copy of SKU Creator v1's `packages/core/src` as committed at **0257a92** (2 Nov 2026), taken with `git archive` on 4 Nov 2026, so nothing uncommitted in v1 came with it. v1 itself is not changed (PD: "don't touch V1 at all").

It holds the generators, the geometry IR, cut lists, drilling, costing, the rules and the price rule. V2 owns this copy from here: changes go here, never back into v1, and v1's later changes don't reach it unless copied on purpose.

Changes made to it in V2, newest first:
- 4 Nov 2026: `costSku` keeps each cost line's exact quantity (`qty_exact`) beside the rounded one, so the engine can price quantities × rates to the paisa.

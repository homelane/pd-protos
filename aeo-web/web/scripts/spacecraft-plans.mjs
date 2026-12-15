// Exports SpaceCraft's confirmed, traced floor plans for "See your home in 3D".
//   node scripts/spacecraft-plans.mjs
// Reads (never writes) ../../SpaceCraft Alterego/spacecraft-plans/*.json and the plan
// images in prototype-3/test-plans/. Writes src/data/spacecraft-plans.json and copies each
// plan image to src/assets/plans/. Both outputs are generated: re-run, don't hand-edit.
//
// Only plans on the list below are exported: confirmed in SpaceCraft (they passed its plan
// checks on Finalize) and traced or drawn over a real floor plan image. A customer's upload
// opens one only if the file is byte-for-byte that image (SHA-256), so nothing is guessed.
//
// Doors and windows err towards more, never fewer (PD, 11 Oct 2026):
// - every door, slider, passage, window and open edge in the trace is kept;
// - a door or window stored on one side of a shared wall is cut on the other side too;
// - a bedroom, living room, study or kitchen with an outside wall and no window gets one,
//   marked `assumed` (listed below when the script runs).
import { createHash } from 'node:crypto';
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { basename, extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const SC = join(ROOT, '../../SpaceCraft Alterego');
const PLANS = [
  { id: 'plan-type-b3-3bhk-1498sft-gog88', tag: 'Type B3', image: '3-bhk-1498-sq-ft.jpg', note: 'Traced, then checked against the builder brochure' },
  { id: 'plan-chatgpt-image-aug-3-2026-11-42-20-pm-uoocq', tag: 'Open kitchen', image: 'ChatGPT Image Aug 3, 2026, 11_42_20 PM.png', note: 'Traced' },
  { id: 'plan-whatsapp-image-2026-04-21-at-23-34-03-lbr53', tag: 'Lakeside', image: 'WhatsApp Image 2026-04-21 at 23.34.03.jpeg', note: 'Drawn over the plan image' },
];
const HABITABLE = new Set(['bed', 'living', 'kitchen', 'study']);
const TOL = 0.5; // feet: rooms sit on wall centre-lines, so shared edges coincide
const OPP = { T: 'B', B: 'T', L: 'R', R: 'L' };

const sha = (buf) => createHash('sha256').update(buf).digest('hex');
const r2 = (n) => Math.round(n * 1000) / 1000;

/** A room side as a line: fixed coordinate, and the range along it. */
function edge(room, side) {
  if (side === 'T') return { fixed: room.y, a: room.x, b: room.x + room.w, horiz: true };
  if (side === 'B') return { fixed: room.y + room.h, a: room.x, b: room.x + room.w, horiz: true };
  if (side === 'L') return { fixed: room.x, a: room.y, b: room.y + room.h, horiz: false };
  return { fixed: room.x + room.w, a: room.y, b: room.y + room.h, horiz: false };
}

/** Parts of a room side with no other room beyond it: outside walls. */
function outside(rooms, i, side) {
  const e = edge(rooms[i], side);
  let free = [[e.a, e.b]];
  rooms.forEach((o, j) => {
    if (j === i) return;
    const f = edge(o, OPP[side]);
    if (Math.abs(f.fixed - e.fixed) > TOL) return;
    free = free.flatMap(([a, b]) => {
      const lo = Math.max(a, f.a), hi = Math.min(b, f.b);
      if (hi <= lo) return [[a, b]];
      return [[a, lo], [hi, b]].filter(([x, y]) => y - x > 0.05);
    });
  });
  return free;
}

function kindOf(o) {
  if (o.type === 'window') return 'window';
  if (o.open) return o.passage ? 'passage' : 'open';
  return o.slide ? 'slider' : 'door';
}

function convert(rec, cfg) {
  const rooms = rec.plan.rooms.map((r) => ({
    label: String(r.label ?? '').replace(/\.{2,}/g, '.').replace(/-(\d)$/, ' $1').trim(),
    // A room labelled Kitchen is a kitchen, whatever type the trace gave it.
    rtype: /kitchen/i.test(r.label ?? '') && r.rtype !== 'kitchen' ? 'kitchen' : r.rtype,
    group: r.group ?? null,
    x: r2(r.x), y: r2(r.y), w: r2(r.w), h: r2(r.h),
  }));
  const ops = rec.plan.openings.map((o) => ({
    room: o.room, side: o.side, off: r2(o.off), w: r2(o.w), kind: kindOf(o),
    ...(o.type === 'window' ? { sill: o.sill ?? 3, head: o.head ?? 7 } : { dh: o.dh ?? 7 }),
    ...(o.hinge ? { hinge: o.hinge } : {}),
  }));

  // 1. Every opening cuts both rooms on a shared wall.
  let twins = 0;
  for (const o of [...ops]) {
    const a = rooms[o.room], e = edge(a, o.side), at = e.a + o.off;
    rooms.forEach((b, j) => {
      if (j === o.room) return;
      const f = edge(b, OPP[o.side]);
      if (Math.abs(f.fixed - e.fixed) > TOL || at < f.a - 0.1 || at > f.b + 0.1) return;
      const has = ops.some((p) => p.room === j && p.side === OPP[o.side] && Math.abs(f.a + p.off - at) < Math.max(p.w, o.w) / 2);
      if (!has) { ops.push({ ...o, room: j, side: OPP[o.side], off: r2(at - f.a), twin: true }); twins++; }
    });
  }

  // 2. A habitable room on an outside wall gets a window if the trace has none.
  const assumed = [];
  rooms.forEach((r, i) => {
    if (!HABITABLE.has(r.rtype) || ops.some((o) => o.room === i && o.kind === 'window')) return;
    let best = null;
    for (const side of ['T', 'R', 'B', 'L']) {
      for (const [a, b] of outside(rooms, i, side)) {
        // keep clear of doors already on this wall
        if (b - a >= 3 && (!best || b - a > best.b - best.a)) best = { side, a, b };
      }
    }
    if (!best) return;
    const e = edge(r, best.side), w = r2(Math.min(4, best.b - best.a - 1));
    ops.push({ room: i, side: best.side, off: r2((best.a + best.b) / 2 - e.a), w, kind: 'window', sill: 3, head: 7, assumed: true });
    assumed.push(`${r.label} (${best.side} wall, ${w} ft)`);
  });

  // 3. The main door: a hinged door on an outside wall.
  for (const o of ops) {
    if (o.kind !== 'door' || o.twin) continue;
    const e = edge(rooms[o.room], o.side), at = e.a + o.off;
    if (outside(rooms, o.room, o.side).some(([a, b]) => at >= a && at <= b)) o.main = true;
  }

  const xs = rooms.flatMap((r) => [r.x, r.x + r.w]), ys = rooms.flatMap((r) => [r.y, r.y + r.h]);
  const beds = new Set(rooms.filter((r) => r.rtype === 'bed').map((r) => r.label.toLowerCase().replace(/[^a-z0-9]/g, '')));
  const sqft = Math.round(rec.plan.sqft ?? rec.sqft ?? 0);
  // A door between two rooms is stored once per room: count each wall position once.
  const count = (k) => new Set(ops.filter((o) => k.includes(o.kind)).map((o) => { const e = edge(rooms[o.room], o.side); return `${e.horiz ? 'h' : 'v'}${Math.round(e.fixed)}:${Math.round(e.a + o.off)}`; })).size;
  return {
    summary: { bhk: beds.size, sqft, rooms: new Set(rooms.map((r) => r.label.toLowerCase())).size, doors: count(['door', 'slider']), windows: count(['window']), assumedWindows: assumed.length, twinsAdded: twins },
    geometry: { units: 'ft', bounds: { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) }, rooms, openings: ops },
    assumed,
  };
}

const out = [];
await mkdir(join(ROOT, 'src/assets/plans'), { recursive: true });
for (const cfg of PLANS) {
  const rec = JSON.parse(await readFile(join(SC, 'spacecraft-plans', `${cfg.id}.json`), 'utf8'));
  if (!rec.plan?.rooms?.length || !rec.plan?.openings?.length) throw new Error(`${cfg.id}: no rooms or openings`);
  const imgPath = join(SC, 'prototype-3/test-plans', cfg.image);
  const img = await readFile(imgPath);
  const ext = extname(cfg.image).toLowerCase().replace('.jpeg', '.jpg');
  const asset = `${cfg.id}${ext}`;
  await copyFile(imgPath, join(ROOT, 'src/assets/plans', asset));
  const { summary, geometry, assumed } = convert(rec, cfg);
  const shas = [...new Set([sha(img), rec.fp?.sha].filter(Boolean))];
  const name = `${cfg.tag}, ${summary.bhk}BHK, ${summary.sqft.toLocaleString('en-IN')} sq ft`;
  out.push({ id: cfg.id, name, tag: cfg.tag, ...summary, image: asset, imageName: basename(cfg.image), sha: shas, how: cfg.note, source: rec.source, version: rec.version, confirmedAt: rec.at, geometry });
  console.log(`${name}: ${summary.rooms} rooms, ${summary.doors} doors, ${summary.windows} windows (${summary.assumedWindows} assumed${assumed.length ? `: ${assumed.join('; ')}` : ''}), ${summary.twinsAdded} one-sided openings cut on both sides`);
}
await writeFile(join(ROOT, 'src/data/spacecraft-plans.json'), JSON.stringify({ _about: 'Generated by scripts/spacecraft-plans.mjs from SpaceCraft confirmed plans. Do not hand-edit.', generatedAt: new Date().toISOString(), plans: out }, null, 1) + '\n');
console.log(`Wrote src/data/spacecraft-plans.json (${out.length} plans) and src/assets/plans/`);

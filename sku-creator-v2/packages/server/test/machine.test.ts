// Machine programs (PD, 12 Nov 2026): each drilled panel as a Homag woodWOP program (.mpr) and a Biesse bSolid program
// (.cix), from the same drilling as the drill sheets and the DXF; a program per face with holes, face B turned over about
// the panel's length; every hole in exactly one program; zipped with a README that says what to check before cutting.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';
import { crc32, inflateRawSync } from 'node:zlib';
import { buildGeometry, cixProgram, drilling, machinePrograms, mprProgram, type DrilledPanel, type DrillOp, type VersionFull } from '@v2/geometry';
import type { ItemRef } from '@v2/engine';
import { zip } from '../src/zip.ts';

const op = (o: Partial<DrillOp> & Pick<DrillOp, 'side' | 'x' | 'y' | 'dia' | 'depth'>): DrillOp => ({ purpose: 'dowel', side_label: '', at: [0, 0, 0], ...o });
const panel: DrilledPanel = {
  ref: 'Side panel (left)', name: 'Side panel', group: 'carcass', length: 720, width: 560, thickness: 18, face_a: 'right face', face_b: 'left face',
  ops: [
    op({ purpose: 'shelf pin', side: 'A', x: 96, y: 37, dia: 5, depth: 12 }),
    op({ purpose: 'joint cam', side: 'A', x: 37.5, y: 100, dia: 15, depth: 13 }),
    op({ purpose: 'handle', side: 'A', x: 300, y: 20, dia: 5, depth: 25 }),
    op({ purpose: 'dowel', side: 'X0', x: 0, y: 69, dia: 8, depth: 22 }),
    op({ purpose: 'dowel', side: 'YW', x: 200, y: 560, dia: 8, depth: 22 }),
    op({ purpose: 'hinge plate', side: 'B', x: 100, y: 37, dia: 5, depth: 12 }),
  ],
};

test('a woodWOP program: header, workpiece, a BohrVert per face hole and a BohrHoriz per edge hole, CRLF and a closing !', () => {
  const t = mprProgram(panel, panel.ops.filter((o) => o.side !== 'B'));
  assert.ok(t.endsWith('!\r\n') && !/[^\r]\n/.test(t), 'CRLF line ends: woodWOP splits on them');
  assert.ok(/^[\x20-\x7e\r\n]*$/.test(t), 'ASCII only');
  assert.match(t, /^\[H\r\nVERSION="4\.0 Alpha"\r\n/);
  assert.match(t, /_BSX=720\.000000\r\n_BSY=560\.000000\r\n_BSZ=18\.000000/);
  assert.match(t, /<100 \\WerkStck\\\r\nLA="720"\r\nBR="560"\r\nDI="18"/);
  assert.equal(t.match(/<102 \\BohrVert\\/g)?.length, 3);
  assert.equal(t.match(/<103 \\BohrHoriz\\/g)?.length, 2);
  assert.match(t, /XA="37\.5"\r\nYA="100"\r\nTI="13"\r\nDU="15"\r\nBM="LS"/);
  assert.match(t, /XA="300"\r\nYA="20"\r\nTI="18"\r\nDU="5"\r\nBM="LSL"/, 'a hole through the board stops at its thickness and slows at the exit');
  assert.match(t, /XA="0"\r\nYA="69"\r\nZA="9"\r\nDU="8"\r\nTI="22"\r\nBM="XP"/, 'in from the X0 end, half way up the board');
  assert.match(t, /XA="200"\r\nYA="560"\r\nZA="9"\r\nDU="8"\r\nTI="22"\r\nBM="YM"/);
});

test('a bSolid program: CID3, the panel in MAINDATA, a BG per hole on its face', () => {
  const t = cixProgram(panel, panel.ops.filter((o) => o.side !== 'B'));
  assert.match(t, /^BEGIN ID CID3\r\n\tREL= 5\.0\r\nEND ID/);
  assert.match(t, /\tLPX=720\r\n\tLPY=560\r\n\tLPZ=18\r\n/);
  const macros = t.split('BEGIN MACRO').slice(1);
  assert.equal(macros.length, 5);
  assert.ok(macros.every((m) => m.includes('\tNAME=BG\r\n') && m.trimEnd().endsWith('END MACRO')));
  const side = (m: string) => Number(m.match(/NAME=SIDE,VALUE=(\d)/)![1]);
  assert.deepEqual(macros.map(side), [0, 0, 0, 4, 3], 'top, top, top, left (X0), back (YW)');
  assert.match(macros[2], /NAME=DP,VALUE=18\r\n.*NAME=DIA,VALUE=5\r\n.*NAME=THR,VALUE=YES/s);
  assert.match(macros[3], /NAME=X,VALUE=69\r\n\tPARAM,NAME=Y,VALUE=9\r\n/, 'an end hole: along that end, half way up the board');
  assert.match(macros[4], /NAME=X,VALUE=200\r\n\tPARAM,NAME=Y,VALUE=9\r\n/);
});

test('face B goes in a second program, the panel turned over about its length', () => {
  const set = machinePrograms({ panels: [panel], doors: [], summary: [], hinges: 0, hinge_marks: [], issues: [], notes: [] }, 'homag', 'B2S 600 x 560 x 720 mm');
  assert.deepEqual(set.programs.map((p) => [p.name, p.face, p.holes]), [['B2S-Side-panel-left-A.mpr', 'A', 5], ['B2S-Side-panel-left-B.mpr', 'B', 1]]);
  assert.match(set.programs[1].text, /XA="100"\r\nYA="523"\r\n/, 'Y becomes width minus Y');
  assert.match(set.readme, /turned over about its length/);
  assert.match(set.readme, /simulate it and dry-run it/);
});

test('a real item: every hole in exactly one program, for both machines, names unique', () => {
  const fx = JSON.parse(fs.readFileSync(new URL('../../engine/fixtures/v1-items.json', import.meta.url), 'utf8')) as { items: Record<string, ItemRef> };
  const it = Object.values(fx.items).find((x) => (x.version as VersionFull).generator_key && x.code === 'B2S')!;
  const d = drilling(buildGeometry(it.version as VersionFull)!);
  const holes = d.panels.reduce((n, p) => n + p.ops.length, 0);
  assert.ok(holes > 20);
  for (const m of ['homag', 'biesse'] as const) {
    const set = machinePrograms(d, m, 'B2S');
    assert.equal(set.programs.reduce((n, p) => n + p.holes, 0), holes, m);
    const ops = set.programs.reduce((n, p) => n + (m === 'homag' ? (p.text.match(/<10[23] /g) ?? []).length : (p.text.match(/BEGIN MACRO/g) ?? []).length), 0);
    assert.equal(ops, holes, `${m}: a macro per hole`);
    assert.equal(new Set(set.programs.map((p) => p.name.toLowerCase())).size, set.programs.length);
    assert.ok(set.programs.every((p) => /^[A-Za-z0-9-]+-[AB]\.(mpr|cix)$/.test(p.name)), m);
    // every hole is on its panel
    for (const p of set.programs) {
      const pan = d.panels.find((x) => x.ref === p.panel)!;
      const xs = m === 'homag' ? [...p.text.matchAll(/XA="([\d.]+)"\r\nYA="([\d.]+)"/g)].map((x) => [+x[1], +x[2]]) : [];
      assert.ok(xs.every(([x, y]) => x >= 0 && x <= pan.length && y >= 0 && y <= pan.width), `${p.name} inside its panel`);
    }
  }
});

test('the zip opens: each file whole, its CRC right', () => {
  const files = [{ name: 'README.txt', text: 'hello\r\n' }, { name: 'B2S-Side-A.mpr', text: mprProgram(panel, panel.ops) }];
  const z = zip(files);
  const end = z.length - 22;
  assert.equal(z.readUInt32LE(end), 0x06054b50);
  assert.equal(z.readUInt16LE(end + 10), 2);
  let at = z.readUInt32LE(end + 16);
  for (const f of files) {
    assert.equal(z.readUInt32LE(at), 0x02014b50);
    const size = z.readUInt32LE(at + 20), n = z.readUInt16LE(at + 28), off = z.readUInt32LE(at + 42), crc = z.readUInt32LE(at + 16);
    assert.equal(z.subarray(at + 46, at + 46 + n).toString(), f.name);
    const ln = z.readUInt16LE(off + 26), body = inflateRawSync(z.subarray(off + 30 + ln, off + 30 + ln + size));
    assert.equal(body.toString(), f.text);
    assert.equal(crc32(body), crc);
    at += 46 + n;
  }
  assert.deepEqual(zip(files), z, 'the same programs make the same bytes');
});

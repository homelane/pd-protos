// SKU Creator V3: a maker's 3D CAD file (the DXF Hettich publishes beside each article, "Article data 2D/3D (DWG/DXF)")
// to a mesh the page draws. The DXF holds one 3DSOLID: an ACIS SAT body, each character stored as 159 minus its code.
// This decodes it, reads its faces (plane and cone surfaces; straight and elliptic edges, any other edge straight between
// its ends), samples each face's edge loops, triangulates each face in its own surface coordinates with three.js, and
// writes positions and triangles in mm in the maker's own frame. Nothing is redrawn by hand: the shape is the maker's.
//
//   node scripts/cad-mesh.mjs <file.dxf> <out.json> "<source note>"
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
import { meshAcisDxf } from '../src/cad/acis.mjs';
const [, , inFile, outFile, note = ''] = process.argv;
if (!inFile || !outFile) { console.error('usage: node scripts/cad-mesh.mjs <file.dxf> <out.json> "<source note>"'); process.exit(1); }

const { positions: pos, indices: idx, faces, skipped } = meshAcisDxf(fs.readFileSync(inFile, 'latin1'));
const r2 = (x) => Math.round(x * 100) / 100;
const bb = [[0, 1, 2].map((k) => Math.min(...pos.filter((_, i) => i % 3 === k))), [0, 1, 2].map((k) => Math.max(...pos.filter((_, i) => i % 3 === k)))];
fs.mkdirSync(path.dirname(outFile), { recursive: true });
fs.writeFileSync(outFile, JSON.stringify({ source: note, file: path.basename(inFile), made: new Date().toISOString().slice(0, 10), faces, skipped, bbox: bb.map((v) => v.map(r2)), positions: pos.map(r2), indices: idx }));
console.log(`${faces} faces, ${idx.length / 3} triangles, ${skipped} skipped; bbox ${JSON.stringify(bb.map((v) => v.map(r2)))} -> ${outFile}`);

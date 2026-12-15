// SpaceCraft's design engine (SpaceCraft Alterego/engine), the one v3, v4, v5 and AICore price through. The society's
// predesign runs it once (scripts/predesign-society.mjs); the studio copilot hands it the visit's brief live, in a child
// process (scripts/design-brief.mjs) so the showcase keeps answering while SpaceCraft designs. It reads SpaceCraft's
// plans and catalogue and writes nothing.
import { readFileSync } from 'node:fs'
import { spawn } from 'node:child_process'
import vm from 'node:vm'
import path from 'node:path'
import { ROOT } from './paths.mjs'

export const SC = path.resolve(ROOT, '..', 'SpaceCraft Alterego')
export const ENGINE = path.join(SC, 'engine', 'index.mjs')

/** What is on SpaceCraft's canvas after a design: rooms, units with their place and price, the quote. */
export const READ = `(function(){
  const rooms = layer.find('.room').map(r => ({ label: r.getAttr('roomLabel') || '', rtype: r.getAttr('rtype') || '', x: r.x(), y: r.y(), w: r.width(), h: r.height() }));
  const inRoom = (cx, cy) => { const r = rooms.find(r => cx >= r.x && cx <= r.x + r.w && cy >= r.y && cy <= r.y + r.h); return r ? r.label : null };
  const units = layer.find('.modular').map(m => { const b = m.getClientRect({ relativeTo: layer, skipShadow: true });
    return { label: m.getAttr('label'), code: m.getAttr('modType'), grade: m.getAttr('grade'), finish: m.getAttr('finish'), price: m.getAttr('price') || 0, x: b.x, y: b.y, w: b.width, h: b.height, room: inRoom(b.x + b.width / 2, b.y + b.height / 2) } });
  const q = quoteTotals();
  return { rooms, units, q: { payable: q.payable, list: Math.round(q.listCore), gst: q.gst, modules: Math.round(q.modules), appliances: Math.round(q.appliances), services: Math.round(q.services), designFee: Math.round(q.designFee) },
    persona: currentParams && currentParams.summary, finish: currentParams && currentParams.finish };
})()`

let names = null
/** Kitchen look names by id, from the catalogue SpaceCraft runs on (the engine's catalogue() leaves the looks out). */
export function lookNames() {
  if (names) return names
  const win = {}
  vm.runInNewContext(readFileSync(path.join(SC, 'prototype-3', 'data', 'hl_catalogue.js'), 'utf8'), { window: win })
  return (names = Object.fromEntries((win.HL_CATALOGUE.kitchen_styles || []).map((s) => [s.id, s.name])))
}

/** A canvas read, grouped by room for the page: { rooms (by value), plan, kitchenLook }. */
export function summarise(r) {
  const kitchenFinish = (r.units.find((u) => u.room && /kitchen/i.test(u.room) && /^ks:/.test(u.finish || '')) || {}).finish || ''
  const byRoom = {}
  for (const u of r.units) { const k = u.room || 'Other'; (byRoom[k] ||= { room: k, units: 0, inr: 0, names: [] }); byRoom[k].units++; byRoom[k].inr += u.price; if (byRoom[k].names.length < 6) byRoom[k].names.push(u.label) }
  return { ...r.q, kitchenLook: lookNames()[kitchenFinish.split(':')[1]] || null, persona: r.persona,
    rooms: Object.values(byRoom).sort((a, b) => b.inr - a.inr), plan: { rooms: r.rooms, units: r.units.map(({ label, room, price, x, y, w, h }) => ({ label, room, price, x, y, w, h })) } }
}

let running = null
/** A first design from a brief (aicore.brief.v1) on a SpaceCraft plan, in a child process. About 15 seconds. */
export function designFromBrief({ brief, plan }) {
  if (running) return Promise.reject(Object.assign(new Error('SpaceCraft is already designing one. Give it a few seconds.'), { status: 409 }))
  running = new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [path.join(ROOT, 'scripts', 'design-brief.mjs')], { cwd: ROOT, stdio: ['pipe', 'pipe', 'pipe'] })
    let out = '', err = ''
    const timer = setTimeout(() => { child.kill(); reject(new Error('SpaceCraft took too long.')) }, 120000)
    child.stdout.on('data', (d) => (out += d))
    child.stderr.on('data', (d) => (err += d))
    child.on('close', (code) => {
      clearTimeout(timer)
      try { const j = JSON.parse(out.trim().split('\n').pop()); j.error ? reject(new Error(j.error)) : resolve(j) }
      catch { reject(new Error(`SpaceCraft stopped (${code}): ${err.trim().split('\n').slice(-2).join(' ') || 'no output'}`)) }
    })
    child.stdin.end(JSON.stringify({ brief, plan }))
  }).finally(() => { running = null })
  return running
}

// The test batch (PD, 12 Nov 2026): ten synthetic modular projects, nameless test homes in the Ben-T series, each with its
// own design of V2 modules and its own colours, dates set so the day has real choices to make: some late, some urgent,
// some with time; one not ready to produce, one a person holds, one escalated, one whose shade hasn't arrived, one whose
// shade has no stock at all, one Homebook already gave a factory. And the board stock the factories hold for them:
// MSL boards in stock, just-in-time boards arrived, due or not ordered.
import { addDays } from './planner.ts';
import type { Write } from './homebook.ts';
import type { Override, StockRow } from './store.ts';

interface M { code: string; label: string; room: string; group: string; w: number; h: number; d: number; qty?: number }
export interface TestProject {
  key: string; note: string; shade: string; shadeName: string;
  /** days from Homebook's today: All-Set-Go (R2P; null: not yet), the move-in date given, the handover the customer was told */
  r2p: number | null; moveIn: number | null; promise?: number;
  factory?: string; override?: 'escalated' | 'hold'; overrideNote?: string;
  /** an escalation open in Homebook */
  escalation?: { level: string; about: string };
  modules: M[];
  /** lines beyond modular (other trades): they set the programme, never go to the panel line */
  other?: M[];
}

const K = (code: string, label: string, w: number, h: number, d: number, qty = 1, group = 'Base'): M => ({ code, label, room: 'Kitchen', group, w, h, d, qty });
const B = (room: string, code: string, label: string, w: number, h: number, d: number, qty = 1): M => ({ code, label, room, group: 'Wardrobe', w, h, d, qty });
const O = (room: string, code: string, label: string): M => ({ code, label, room, group: 'Services', w: 0, h: 0, d: 0 });
const PAINT = O('Living', 'SVC-PAINT-WALLS', 'Painting, walls'), CEILING = O('Living', 'SVC-FC-ISLAND', 'False ceiling, central island');
const MANY = [PAINT, CEILING, O('Living', 'SVC-ELEC-POINTS', 'Electrical points'), O('Bathroom', 'SVC-TILES', 'Bathroom tiling'), O('Living', 'FUR-SOFA-3S', 'Sofa, three seats'), O('Dining', 'FUR-DINING-6', 'Dining table, six seats')];

// All-Set-Go back from today so the programme matters: some late, some to start now, some with time
export const TEST_PROJECTS: TestProject[] = [
  { key: 'T1', note: 'L kitchen, all modular (45 days), day 38: late', shade: 'cfs-lw-su-s-7254sd', shadeName: 'Straight Pine', r2p: -38, moveIn: 30, modules: [
    K('B2S', 'Base 2 shutter', 800, 720, 560, 2), K('B3DR', 'Base 3 drawer', 600, 720, 560), K('BLC2S', 'Base L corner', 950, 720, 560), K('W2S', 'Wall 2 shutter', 900, 600, 330, 2, 'Wall'), K('W1S', 'Wall 1 shutter', 450, 600, 330, 1, 'Wall'), K('T2S', 'Tall 2 shutter', 900, 2000, 560, 1, 'Tall')] },
  { key: 'T2', note: 'Galley kitchen, escalated in Homebook and here', shade: 'cfs-1015-mf', shadeName: 'Jade Black', r2p: -28, moveIn: 40, override: 'escalated', overrideNote: 'customer moving in early, city head asked', escalation: { level: 'L2', about: 'Customer chasing the dispatch date' }, modules: [
    K('B2S', 'Base 2 shutter', 900, 720, 560), K('B2DR', 'Base 2 drawer', 600, 720, 560), K('W2S', 'Wall 2 shutter', 900, 600, 330, 2, 'Wall')] },
  { key: 'T3', note: 'Two bedrooms of wardrobes and lofts on an MSL board running low; Homebook gave it MA Interiors', factory: 'MA Interiors', shade: 'cfs-2216-rf-crystal-z', shadeName: 'Cashmere Weave', r2p: -24, moveIn: 45, modules: [
    B('Bedroom 1', 'HW-2S', 'Hinged wardrobe 2 shutter', 1000, 2100, 560, 2), B('Bedroom 2', 'HW-1S', 'Hinged wardrobe 1 shutter', 500, 2100, 560), B('Bedroom 1', 'LBL-2S', 'Loft 2 shutter', 1000, 500, 560, 2)] },
  { key: 'T4', note: 'Kitchen and vanity with painting (55 days), in a shade with no stock and none ordered', shade: 'cfs-2010-sf', shadeName: 'Ash Grey', r2p: -32, moveIn: 50, other: [PAINT], modules: [
    K('B2S', 'Base 2 shutter', 800, 720, 560), K('W2S', 'Wall 2 shutter', 800, 600, 330, 1, 'Wall'), B('Bathroom', 'VSB1S', 'Vanity base', 600, 550, 560), B('Bathroom', 'VW2S', 'Vanity wall cabinet', 850, 900, 305)] },
  { key: 'T5', note: 'Wardrobe and study with a false ceiling and painting (55 days), just started', shade: 'cfs-2228-cv-crystal-z', shadeName: 'Willow Bloom', r2p: -3, moveIn: 62, other: [PAINT, CEILING], modules: [
    B('Bedroom 1', 'HW-2S', 'Hinged wardrobe 2 shutter', 1200, 2100, 560), B('Study', 'STPDR', 'Study table with drawer', 1200, 750, 580), B('Bedroom 1', 'LBL-1S', 'Loft 1 shutter', 600, 400, 330)] },
  { key: 'T6', note: 'Small kitchen, shoe rack and loft; Homebook already gave it Avayukta', shade: 'cfs-lw-su-s-7254sd', shadeName: 'Straight Pine', r2p: -26, moveIn: 35, factory: 'Avayukta', modules: [
    B('Foyer', 'SR3FD1BD', 'Shoe rack', 600, 1350, 300), B('Foyer', 'LBL-2S', 'Loft 2 shutter', 900, 500, 430), K('B2S', 'Base 2 shutter', 700, 720, 560), K('W1S', 'Wall 1 shutter', 600, 600, 330, 1, 'Wall')] },
  { key: 'T7', note: 'Large acrylic kitchen (45 days), day 33, its boards arrive tomorrow; Homebook gave it MA Interiors, which is full for days', factory: 'MA Interiors', shade: 'cfs-acs-bm-ap-021', shadeName: 'Mud Ash', r2p: -33, moveIn: 30, modules: [
    K('T2S', 'Tall 2 shutter', 900, 2000, 560, 2, 'Tall'), K('B2S', 'Base 2 shutter', 900, 720, 560, 3), K('B3DR', 'Base 3 drawer', 600, 720, 560), K('W2S', 'Wall 2 shutter', 900, 600, 330, 3, 'Wall')] },
  { key: 'T8', note: 'Wardrobes, design still being finished: not ready to produce', shade: 'cfs-os-os-0001', shadeName: 'Cement Blue-OS', r2p: null, moveIn: 60, modules: [
    B('Bedroom 1', 'HW-2S', 'Hinged wardrobe 2 shutter', 1000, 2100, 560, 2)] },
  { key: 'T9', note: 'Kitchen held: the site is not ready, though it should start now', shade: 'cfs-2228-cv-crystal-z', shadeName: 'Willow Bloom', r2p: -30, moveIn: 40, override: 'hold', overrideNote: 'site not ready, civil work pending', modules: [
    K('B2S', 'Base 2 shutter', 800, 720, 560, 2), K('W2S', 'Wall 2 shutter', 800, 600, 330, 2, 'Wall')] },
  { key: 'T10', note: 'Whole home (75 days) whose customer was told an earlier handover, and has asked', shade: 'cfs-1015-mf', shadeName: 'Jade Black', r2p: -42, moveIn: null, promise: 14, escalation: { level: 'L1', about: 'Customer asked for the handover date' }, other: MANY, modules: [
    K('B2S', 'Base 2 shutter', 800, 720, 560), K('B2DR', 'Base 2 drawer', 800, 720, 560), K('W2S', 'Wall 2 shutter', 800, 600, 330, 2, 'Wall'), B('Bedroom 1', 'HW-2S', 'Hinged wardrobe 2 shutter', 1000, 2100, 560)] },
];

/** The events that put a test project in Homebook: its move-in date, its locked design, the BOM SpaceCraft's Send would
 *  have sent (version 1), ready to produce, and a factory where one is set. */
export function eventsFor(id: string, t: TestProject, today: string, sku: (code: string) => string | null): Write[] {
  const at = (n: number) => `${addDays(today, n)}T05:30:00.000Z`;
  const e = (key: string, type: string, actor: string, data: Record<string, unknown>) => ({ orderId: id, event: { id: `${id}-factory-test-${key}`, type, actor, data } });
  const all = [...t.modules, ...(t.other ?? [])];
  const rooms = [...new Set(all.map((m) => m.room))].map((room) => ({ room, modules: all.filter((m) => m.room === room).map((m, i) => ({
    uid: `${room.toLowerCase().replace(/\W+/g, '-')}-${i + 1}`, module: m.code, code: m.code, sku: sku(m.code), label: m.label, group: m.group, w: m.w, h: m.h, d: m.d, qty: m.qty ?? 1,
    ...(m.group === 'Services' ? {} : { finish: { key: t.shade, shadeCode: t.shade, shade: t.shadeName, name: t.shadeName } }),
  })) }));
  const out: Write[] = [];
  if (t.moveIn != null) out.push(e('move-in', 'order.date_driver_set', 'sys:factory-test', { kind: 'move_in', by: addDays(today, t.moveIn), note: 'Synthetic test home for the factory planner' }));
  out.push(e('design', 'design.version', 'sys:factory-test', { version: 1, note: `Synthetic modular design: ${t.note}`, rooms }));
  out.push(e('bom', 'bom.version', 'sys:factory-test', { version: '1', designVersion: 1, source: 'spacecraft', fileStatus: 'accepted', records: t.modules.reduce((n, m) => n + (m.qty ?? 1), 0), modules: t.modules.reduce((n, m) => n + (m.qty ?? 1), 0) }));
  if (t.r2p != null) out.push(e('r2p', 'task.done', 'sys:factory-test', { taskId: 'ready_to_produce', actual: at(t.r2p) }));
  if (t.factory) out.push(e('factory', 'factory.assigned', 'role:planner', { primary: t.factory, shutter: 'same', engagement: 'Leased Line', city: 'Bengaluru' }));
  if (t.promise != null) out.push(e('promise', 'promise.made', 'role:project_manager', { handover: addDays(today, t.promise), channel: 'call' }));
  if (t.escalation) out.push(e('escalation', 'escalation.raised', 'role:project_manager', { id: `${id}-esc-1`, level: t.escalation.level, about: t.escalation.about, owner: 'project_manager' }));
  return out;
}

/** The board stock for the test batch, by the boards its projects need. Carcass prelam and Straight Pine are MSL boards in
 *  stock; Cashmere Weave is MSL and low; Jade Black has arrived, just in time; Mud Ash arrives tomorrow; Ash Grey and the
 *  rest have no stock and none ordered. */
export function testStock(boards: string[], today: string): StockRow[] {
  const row = (board: string, x: Partial<StockRow>): StockRow => ({ board, sap: null, kind: 'jit', on_hand: 0, msl: 0, max: 0, lead_days: 7, arrivals: [], ...x });
  return [...new Set(boards)].sort().map((b) => {
    if (/Frosty White \(Prelam\)/.test(b)) return row(b, { kind: 'msl', on_hand: b.includes('|18|') ? 90 : 30, msl: b.includes('|18|') ? 40 : 10, max: b.includes('|18|') ? 120 : 40, lead_days: 5 });
    if (/Straight Pine/.test(b)) return row(b, { kind: 'msl', on_hand: 30, msl: 12, max: 40, lead_days: 7 });
    if (/Cashmere Weave/.test(b)) return row(b, { kind: 'msl', on_hand: 9, msl: 10, max: 30, lead_days: 8 });
    if (/Jade Black/.test(b)) return row(b, { kind: 'jit', lead_days: 6, arrivals: [{ sheets: 14, on: today, ref: 'PO-TEST-0001' }] });
    if (/Mud Ash/.test(b)) return row(b, { kind: 'jit', lead_days: 12, arrivals: [{ sheets: 16, on: addDays(today, 1), ref: 'PO-TEST-0002' }] });
    if (/Willow Bloom/.test(b)) return row(b, { kind: 'jit', lead_days: 7, arrivals: [{ sheets: 10, on: addDays(today, -2), ref: 'PO-TEST-0003' }] });
    return row(b, { kind: 'jit', lead_days: 10 });
  });
}

/** A test project as the planner reads it, without Homebook: the same lines, dates and priorities the demo puts there.
 *  `n` numbers it in the Ben-T series (3020000100 + n), so scenarios never meet a real or demo id. */
export function projectOf(t: TestProject, n: number, today: string): import('./parts.ts').Project {
  const all = [...t.modules, ...(t.other ?? [])];
  return {
    id: `Ben-T-30200001${String(n).padStart(2, '0')}`, city: 'Bengaluru', status: t.r2p == null ? 'design' : 'r2p_done',
    r2p: t.r2p == null ? null : addDays(today, t.r2p), moveIn: t.moveIn == null ? null : addDays(today, t.moveIn), dispatchDue: null,
    factory: t.factory ?? null, designVersion: 1, bomVersion: 1, started: false,
    lines: all.map((m, i) => ({ uid: `${m.room.toLowerCase().replace(/\W+/g, '-')}-${i + 1}`, code: m.code, label: m.label, room: m.room, w: m.w, h: m.h, d: m.d, qty: m.qty ?? 1, picks: (m.group === 'Services' ? {} : { shutter: t.shade }) as Record<string, string> })),
    promised: t.promise == null ? null : addDays(today, t.promise),
    escalations: t.escalation ? [t.escalation] : [],
  };
}

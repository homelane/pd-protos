// Homebook, the order ledger: the projects come from it (who is ready to produce, their dates, their locked design's
// modules) and the factory's new BOM and cut list go back to it as a new bom.version, with the files as
// factory_file.synced and the factory as factory.assigned. Plain HTTP, as SpaceCraft's Send posts (no auth on the
// sandbox). Every event carries a stable id, so a push made twice is filed once.
import { LEDGER } from './paths.ts';
import type { Line, Project } from './parts.ts';

type J = Record<string, any>;
const get = async (path: string, ledger = LEDGER()) => {
  const r = await fetch(ledger + path);
  if (!r.ok) throw new Error(`Homebook answered ${r.status} at ${path}`);
  return r.json() as Promise<J>;
};
const day = (x: string | null | undefined) => (x ? String(x).slice(0, 10) : null);

/** Homebook's day (the sandbox keeps its own clock). */
export async function today(ledger = LEDGER()): Promise<string> {
  return (await get('/api/health', ledger)).today ?? new Date().toISOString().slice(0, 10);
}

/** A home as the factory sees it: its dates and its locked design's modules. */
export async function project(id: string, ledger = LEDGER()): Promise<Project> {
  const s = await get(`/api/orders/${encodeURIComponent(id)}?full=1`, ledger);
  const ev = await get(`/api/orders/${encodeURIComponent(id)}/events`, ledger);
  const events = (ev.events ?? ev) as J[];
  const boms = (s.artefacts?.boms ?? []) as J[];
  const lastBom = boms[boms.length - 1];
  const designs = events.filter((e) => e.type === 'design.version');
  const dv = lastBom?.designVersion ?? designs[designs.length - 1]?.data?.version ?? null;
  const design = designs.filter((e) => e.data?.version === dv).pop() ?? designs[designs.length - 1];
  const lines: Line[] = [];
  for (const room of (design?.data?.rooms ?? []) as J[]) {
    for (const m of (room.modules ?? []) as J[]) {
      lines.push({
        uid: String(m.uid ?? `${room.room}-${lines.length + 1}`), code: String(m.code ?? m.module ?? ''), label: String(m.label ?? m.code ?? ''), room: String(room.room ?? ''),
        w: Number(m.w) || 0, h: Number(m.h) || 0, d: Number(m.d) || 0, qty: Number(m.qty) || 1,
        // the shutter's shade as V2 codes it; the carcass stays at the module's own default
        picks: m.finish?.shadeCode ? { shutter: String(m.finish.shadeCode) } : {},
      });
    }
  }
  const t = s.tasks ?? {};
  return {
    id, city: s.site?.city ?? 'Bengaluru', status: s.status ?? '',
    r2p: day(t.ready_to_produce?.actual), moveIn: day(s.moveIn?.date),
    dispatchDue: day(t.dispatch?.expected ?? t.dispatch?.planned),
    factory: s.factory?.primary ?? null,
    designVersion: dv == null ? null : Number(dv),
    bomVersion: boms.reduce((n, b) => Math.max(n, Number.parseFloat(String(b.version)) || 0), 0),
    lines, started: !!t.production_start?.actual,
    promised: day(s.promise?.current?.date), handoverExpected: day(s.handover?.expected ?? s.handover?.planned),
    escalations: ((s.escalations ?? []) as J[]).filter((x) => !x.resolvedAt).map((x) => ({ level: String(x.level ?? 'L1'), about: String(x.about ?? '') })),
  };
}

/** Every active home in the ledger, read as projects. */
export async function projects(ledger = LEDGER()): Promise<Project[]> {
  const list = await get('/api/orders?status=active', ledger);
  const ids = ((list.rows ?? []) as J[]).map((r) => String(r.id));
  const out: Project[] = [];
  for (const id of ids) out.push(await project(id, ledger));
  return out;
}

export interface Write { orderId: string; event: { id: string; type: string; actor: string; data: J } }

/** Post events to the ledger, one by one in order (as SpaceCraft's Send does). */
export async function post(writes: Write[], ledger = LEDGER()): Promise<{ ok: number; skipped: number; errors: string[] }> {
  let ok = 0, skipped = 0;
  const errors: string[] = [];
  for (const w of writes) {
    const r = await fetch(`${ledger}/api/events`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ orderId: w.orderId, source: 'factory', event: w.event }) });
    const j = await r.json().catch(() => ({})) as J;
    if (!r.ok || j.ok === false) errors.push(`${w.orderId} ${w.event.type}: ${j.reason ?? j.error ?? r.status}`);
    else if (j.duplicate || j.skipped) skipped++;
    else ok++;
  }
  return { ok, skipped, errors };
}

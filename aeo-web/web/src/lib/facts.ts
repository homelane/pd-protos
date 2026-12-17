import { getCollection } from 'astro:content';
import { BRAND } from '../brand';

export type Fact = {
  id: string;
  group: string;
  label: string;
  display: string;
  value: string | number;
  unit?: string;
  note?: string;
  detail?: string[];
  source: string;
  sourceUrl?: string;
  checked: string;
  status: 'awaiting' | 'approved' | 'needs-fix';
  approvedBy?: string;
  approvedOn?: string;
  candidates?: { display: string; source: string }[];
};

export type Segment = { kind: 'text'; text: string } | { kind: 'fact'; fact: Fact };

const TOKEN = /\{(fact|calc):([a-z0-9_]+)\}/g;

/** Values worked out from facts, never typed: {calc:id} in copy. */
const CALCS: Record<string, { ids: string[]; label: string; display: (v: number[]) => string }> = {
  start_weeks: {
    ids: ['visit_lead_days', 'design_days', 'delivery_days', 'handover_days', 'move_in_buffer_days'],
    label: 'Weeks from first studio visit to move-in',
    display: (v) => `about ${Math.round(v.reduce((a, b) => a + b, 0) / 7)} weeks`,
  },
};

async function calc(id: string): Promise<Fact> {
  const c = CALCS[id];
  if (!c) throw new Error(`Unknown calc "${id}"`);
  const inputs = await Promise.all(c.ids.map(fact));
  return {
    id: `calc:${id}`,
    group: 'Calculated',
    label: c.label,
    display: c.display(inputs.map((f) => Number(f.value))),
    value: 0,
    source: `Calculated from ${inputs.map((f) => f.label.toLowerCase()).join(', ')}`,
    checked: inputs.map((f) => f.checked).sort().pop()!,
    status: inputs.every(approved) ? 'approved' : 'awaiting',
  };
}

let cache: Map<string, Fact> | null = null;

export async function factMap(): Promise<Map<string, Fact>> {
  if (cache && !import.meta.env.DEV) return cache;
  const all = await getCollection('facts');
  cache = new Map(all.map((e) => [e.id, { id: e.id, ...e.data } as Fact]));
  return cache;
}

export async function fact(id: string): Promise<Fact> {
  const f = (await factMap()).get(id);
  if (!f) throw new Error(`Unknown fact "${id}". Add it to ${BRAND.contentDir}/data/facts.json`);
  return f;
}

export const approved = (f: Fact) => f.status === 'approved';

/** Split copy into text and fact segments, so the page can mark each fact. */
export async function segments(text: string): Promise<Segment[]> {
  const map = await factMap();
  const out: Segment[] = [];
  let last = 0;
  for (const m of text.matchAll(TOKEN)) {
    if (m.index! > last) out.push({ kind: 'text', text: text.slice(last, m.index) });
    const f = m[1] === 'calc' ? await calc(m[2]) : map.get(m[2]);
    if (!f) throw new Error(`Unknown fact "${m[2]}" in: ${text}`);
    out.push({ kind: 'fact', fact: f });
    last = m.index! + m[0].length;
  }
  if (last < text.length) out.push({ kind: 'text', text: text.slice(last) });
  return out;
}

/** Plain text with facts resolved, for meta tags and structured data. */
export async function plain(text: string): Promise<string> {
  return (await segments(text)).map((s) => (s.kind === 'text' ? s.text : s.fact.display)).join('');
}

/** True when every fact the text uses is approved. Machine outputs only carry approved facts. */
export async function allApproved(text: string): Promise<boolean> {
  return (await segments(text)).every((s) => s.kind === 'text' || approved(s.fact));
}

/** Public facts the islands need, passed as props (never gated values). */
export async function timelineFacts() {
  const [design, afterKeys, build, buildB, handover, phone] = await Promise.all(
    ['design_days', 'after_keys_days', 'delivery_days', 'delivery_days_b', 'handover_days', 'phone'].map(fact),
  );
  return {
    designDays: Number(design.value),
    afterKeysDays: Number(afterKeys.value),
    buildDays: Number(build.value),
    buildDaysB: Number(buildB.value),
    handoverDays: Number(handover.value),
    phone: phone.display,
  };
}

export async function tierFacts() {
  return Promise.all(['tier_essential', 'tier_comfort', 'tier_luxury'].map(fact)).then((ts) =>
    ts.map((t) => ({ id: String(t.value), name: t.label, line: t.display, detail: t.detail ?? [] })),
  );
}

/** Durations the move-in planner needs, all public facts. */
export async function plannerDurations() {
  const ids = ['visit_lead_days', 'design_days', 'after_keys_days', 'delivery_days', 'delivery_days_b', 'civil_extra_days', 'handover_days', 'move_in_buffer_days',
    'measure_after_booking_days', 'pay_design_after_booking_days', 'dispatch_after_signoff_days', 'site_ready_before_dispatch_days'];
  const [visitLead, design, afterKeys, build, buildB, civil, handover, buffer, measureAfter, payDesign, dispatchAfter, siteReadyBefore] = (await Promise.all(ids.map(fact))).map((f) => Number(f.value));
  return { visitLead, design, afterKeys, build, buildB, civil, handover, buffer, measureAfter, payDesign, dispatchAfter, siteReadyBefore };
}

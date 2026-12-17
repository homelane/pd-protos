// Can a smaller model draw a sofa as well? (PD, 9 Nov 2026: "Can this 3D drawing be done by a Haiku or a Sonnet model as
// well, with an equal degree of precision? ... In the sofa category, I would want to see all the fabric options created by
// Sonnet and Haiku. You can use the APIs for this work"). A trial on Claude's API with V2's own key (every call in V2's
// spend ledger, inside its caps): each model gets the same brief V1's designs were drawn from (the upholsterer's kit and
// the 3D building blocks as code, the sofa's sizes, seat height and legs, three of the store's photos), writes the design
// as a function, sees front, side and plan drawings of what it made, and fixes it once. Opus runs the same brief, so the
// comparison is like for like; V1's live design stands beside them. A model's code runs in a sealed context holding only
// the kit and the building blocks, with a time limit. Every result is kept with each fabric its range is sold in, for the
// Design trials screen.
//   npm run designs:trial                         Royal Chester, Elara and Mavaro, by Opus, Sonnet and Haiku, one fix round
//   npm run designs:trial -- --designs elara --models haiku --rounds 0
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import type Anthropic from '@anthropic-ai/sdk';
import { claude, record, spent, usageOf, type Model } from '@v2/agents';
import { elevationSvg, planSvg, sideElevationSvg, type GeometryIR, type Part } from '@v2/geometry';
import * as IR from '../../packages/geometry/src/ir.ts';
import * as KIT from '../../packages/geometry/src/generators/hlsofa/kit.ts';
import { SOFAS, NEW_RANGE_FABRICS, OLD_RANGE_FABRICS, type SofaConfig } from '../../packages/geometry/src/generators/hlsofa/data.ts';
import { NEW_DESIGNS } from '../../packages/geometry/src/generators/hlsofa/newRange.ts';
import { CLASSIC_DESIGNS } from '../../packages/geometry/src/generators/hlsofa/classicRange.ts';
import { ROOT } from '../../nucleus/scripts/lib.ts';

const argv = (k: string, d: string) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
const DESIGNS = argv('designs', 'royal_chester,elara,mavaro').split(',');
const MODELS: Record<string, Model> = { opus: 'claude-opus-5-5', sonnet: 'claude-sonnet-5-5', haiku: 'claude-haiku-5-5' };
const PICK = argv('models', 'opus,sonnet,haiku').split(',').filter((m) => MODELS[m]);
const ROUNDS = Number(argv('rounds', '1'));
const API = process.env.V2_API ?? 'http://127.0.0.1:4192';
const TOKEN = fs.readFileSync(process.env.V2_TOKEN_FILE ?? path.join(ROOT, '.data/token'), 'utf8').trim();
const RUN = `sofas-${new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-')}`;
const OUT = path.join(ROOT, 'designs/trials', RUN);
// the trial's own cap, inside V2's: $20 in all (PD, 4 Nov 2026), and this run no more than $6
const CAP_TOTAL = 20, CAP_RUN = 6;
const LEGS: Record<string, { leg: string; legFinish: Part['finish'] }> = {
  steel: { leg: '#2a2b2e', legFinish: 'metal' }, metal: { leg: '#2f3033', legFinish: 'metal' },
  wood: { leg: '#5a3a26', legFinish: 'satin' }, pvc: { leg: '#3a2c24', legFinish: 'satin' }, abs: { leg: '#2c2622', legFinish: 'satin' },
};

const port = claude();
if (!port) throw new Error("V2's key is not on this Mac: ~/.protos/sku-creator-v2.env");
let runCost = 0;

// ------------------------------------------------------------------------------------------------- the brief --
const IR_SRC = fs.readFileSync(path.join(ROOT, 'packages/geometry/src/ir.ts'), 'utf8');
const KIT_SRC = fs.readFileSync(path.join(ROOT, 'packages/geometry/src/generators/hlsofa/kit.ts'), 'utf8');
/** the parts of ir.ts a design builds with: the Part type and its pieces, and the building blocks */
function irDoc(): string {
  const take = (re: RegExp) => { const m = re.exec(IR_SRC); if (!m) return ''; let i = m.index, depth = 0, seen = false; for (; i < IR_SRC.length; i++) { if (IR_SRC[i] === '{') { depth++; seen = true; } if (IR_SRC[i] === '}') { depth--; if (seen && depth === 0) break; } } return IR_SRC.slice(m.index, i + 1); };
  const line = (re: RegExp) => re.exec(IR_SRC)?.[0] ?? '';
  return [line(/export type PartShape[^\n]*/), take(/export interface Profile/), line(/export type PartFinish[^\n]*/), line(/export type FabricKind[^\n]*/), take(/export interface Tufting/),
    take(/export interface Part \{/), ...['box', 'boxFrom', 'cylinder', 'sphere', 'extrude', 'cushion', 'lathe', 'tube'].map((f) => take(new RegExp(`export function ${f}\\(`)))].filter(Boolean).join('\n\n');
}
const SYSTEM = `You are a 3D furniture modeller writing procedural geometry for HomeLane's catalogue. A sofa is drawn by a function that lays out parts (upholstered blocks, cushions, bolsters, piping, buttons, legs) to the sofa's drawing, so it can be shown in 3D and placed in a home design. You get the building blocks and the upholsterer's kit as source code, the sofa's sizes, seat height and legs, and photos of it from the HomeLane Store.

Reply with one \`\`\`js code block holding \`function build({ config, size, look, spec }) { ... }\` that returns an array of parts. Plain JavaScript: no TypeScript types, no imports, no require. Every building block and kit helper is already in scope by its name (box, boxFrom, cylinder, sphere, extrude, cushion, lathe, tube, measure, block, bolster, piping, buttons, taperedLeg, turnedFoot, bladeLeg, split, diamond, rounded, profiled, shade), with the signatures in the source. Math is there; nothing else is.

Millimetres. x is across the sofa, centred on 0 (from -size.w/2 to size.w/2); y is up from the floor (0 to size.h); z runs from the back, at the wall (0), toward the room (size.d). Keep the whole sofa inside size.w x size.d x size.h, standing on the floor. Every upholstered part is in look.fabric with finish 'fabric' and fabric look.kind (the kit's helpers do this for you); legs and any exposed frame in look.leg with look.legFinish. Draw it as the photos show it: its arms and their shape, the back, the seat and back cushions and how many, any tufting, buttons, piping or bolsters, the legs. A plain box is not a sofa.`;

type Spec = (typeof SOFAS)[number];
const configOf = (s: Spec): SofaConfig => (s.sizes['3s'] ? '3s' : s.sizes['2s'] ? '2s' : Object.keys(s.sizes)[0] as SofaConfig);
async function photosOf(s: Spec, config: SofaConfig): Promise<{ data: string; from: string }[]> {
  const rows = (await (await fetch(`${API}/api/items`, { headers: { authorization: `Bearer ${TOKEN}` } })).json() as { rows: { sku_id: string; name: string; category: string; closed?: unknown }[] }).rows;
  const seats = config.startsWith('3') ? /\b(3|three)[ -]?seater/i : config.startsWith('2') ? /\b(2|two)[ -]?seater/i : /\b(1|single|one)[ -]?seater/i;
  const mine = rows.filter((r) => r.category === 'furniture.sofas' && !r.closed && r.name.toLowerCase().startsWith(s.name.toLowerCase()));
  const it = mine.find((r) => seats.test(r.name) && !/lounger|sectional|cum bed/i.test(r.name)) ?? mine[0];
  if (!it) return [];
  const out: { data: string; from: string }[] = [];
  for (let n = 0; n < 3; n++) {
    const r = await fetch(`${API}/api/catalogue/photo/${encodeURIComponent(it.sku_id)}/${n}.jpg`, { headers: { authorization: `Bearer ${TOKEN}` } });
    if (r.ok) out.push({ data: Buffer.from(await r.arrayBuffer()).toString('base64'), from: it.name });
  }
  return out;
}
const briefOf = (s: Spec, config: SofaConfig) => {
  const size = s.sizes[config]!;
  return `The sofa: ${s.name} (the maker's design "${s.design}"), drawn as ${config === '3s' ? 'a 3 seater' : config === '2s' ? 'a 2 seater' : config}. Its size: ${Math.round(size.w)} wide (size.w), ${Math.round(size.d)} deep (size.d), ${Math.round(size.h)} high (size.h); seat height ${Math.round(s.seat_h)} mm (spec.seat_h). Its legs: ${s.legs}. It is upholstered; the photos show it in one of the fabrics it is sold in (the fabric is look.fabric: draw it in that, not in the photo's colour).

\`config\` is "${config}". \`spec\` is ${JSON.stringify({ id: s.id, name: s.name, seat_h: s.seat_h, legs: s.legs })}. \`look\` is { fabric, kind, leg, legFinish }.

The building blocks (packages/geometry/src/ir.ts):
\`\`\`ts
${irDoc()}
\`\`\`

The upholsterer's kit every HomeLane sofa is built from (packages/geometry/src/generators/hlsofa/kit.ts):
\`\`\`ts
${KIT_SRC}
\`\`\``;
};

// ----------------------------------------------------------------------------------------- running its code --
/** a model's function run sealed: only the kit and the building blocks in reach, two seconds at most */
function runDesign(code: string, s: Spec, config: SofaConfig, look: { fabric: string; kind: Part['fabric']; leg: string; legFinish: Part['finish'] }): Part[] {
  const ctx = vm.createContext(Object.freeze({
    Math, Number, Array, Object, JSON, isFinite, isNaN,
    box: IR.box, boxFrom: IR.boxFrom, cylinder: IR.cylinder, sphere: IR.sphere, extrude: IR.extrude, cushion: IR.cushion, lathe: IR.lathe, tube: IR.tube, measure: IR.measure,
    block: KIT.block, bolster: KIT.bolster, piping: KIT.piping, buttons: KIT.buttons, taperedLeg: KIT.taperedLeg, turnedFoot: KIT.turnedFoot, bladeLeg: KIT.bladeLeg,
    split: KIT.split, diamond: KIT.diamond, rounded: KIT.rounded, profiled: KIT.profiled, shade: KIT.shade,
    __args: Object.freeze({ config, size: s.sizes[config], look, spec: { id: s.id, name: s.name, seat_h: s.seat_h, legs: s.legs } }),
  }), { codeGeneration: { strings: false, wasm: false } });
  const parts = vm.runInContext(`${code}\n;build(__args)`, ctx, { timeout: 2000 }) as Part[];
  if (!Array.isArray(parts) || !parts.length) throw new Error('build returned no parts');
  // structured clone keeps it out of the sealed context and refuses anything but data
  const out = structuredClone(parts.flat()) as Part[];
  for (const p of out) {
    if (!p || typeof p.shape !== 'string' || !Array.isArray(p.size) || !Array.isArray(p.at)) throw new Error('a part without its shape, size or place');
    if ([...p.size, ...p.at].some((x) => typeof x !== 'number' || !Number.isFinite(x))) throw new Error(`part ${p.id}: a size or place that is not a number`);
  }
  return out;
}
const codeOf = (text: string) => /```(?:js|javascript)?\s*\n([\s\S]*?)```/.exec(text)?.[1]?.trim() ?? null;

/** its front, side and plan, drawn as V2 draws them, as pictures */
function drawings(parts: Part[], name: string): { view: string; png: string }[] {
  const ir: GeometryIR = { parts, bounds: IR.measure(parts), metrics: {} };
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'v2-trial-'));
  const out: { view: string; png: string }[] = [];
  try {
    const o = { showDims: true, colorFor: (p: Part) => p.color ?? '#c8ccd1' };
    for (const [view, svg] of [['front', elevationSvg(ir, o)], ['side', sideElevationSvg(ir, o)], ['plan', planSvg(ir, o)]] as const) {
      const f = path.join(dir, `${view}.svg`);
      fs.writeFileSync(f, svg);
      execFileSync('qlmanage', ['-t', '-s', '700', '-o', dir, f], { stdio: 'ignore' });
      const png = path.join(dir, `${view}.svg.png`);
      if (fs.existsSync(png)) out.push({ view, png: fs.readFileSync(png).toString('base64') });
    }
  } catch { /* drawn as far as it went */ } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  void name;
  return out;
}

// ------------------------------------------------------------------------------------------------ one model --
async function ask(model: Model, messages: Anthropic.Beta.BetaMessageParam[], label: string) {
  const s = spent();
  if (s.total + 0.6 > CAP_TOTAL) throw new Error(`V2's agents have spent $${s.total.toFixed(2)} of the $${CAP_TOTAL} cap`);
  if (runCost + 0.6 > CAP_RUN) throw new Error(`this trial has spent $${runCost.toFixed(2)} of its $${CAP_RUN}`);
  const p = { model, max_tokens: 16000, system: SYSTEM, messages, output_config: { effort: 'high' } } as Parameters<NonNullable<typeof port>['create']>[0];
  let msg: Anthropic.Beta.BetaMessage;
  try { msg = await port!.create(p); }
  catch (e) { if (!/effort|output_config/i.test(String((e as Error).message))) throw e; const { output_config: _o, ...q } = p as typeof p & { output_config?: unknown }; msg = await port!.create(q); }
  const u = usageOf(model, msg.usage);
  runCost += u.cost;
  record({ at: new Date().toISOString(), run: 0, agent: `trial:${label}`, model, cost: u.cost, store: 'designs trial (no store)' });
  return { msg, usage: u };
}

interface Result { by: string; model: string | null; label: string; config: SofaConfig; ok: boolean; error: string | null; rounds: { round: number; ok: boolean; error: string | null; parts: number; bounds: { w: number; h: number; d: number } | null; cost: number; out_tokens: number }[];
  cost: number; code: string | null; parts: Part[] | null; colours: Record<string, string[]> | null; bounds: { w: number; h: number; d: number } | null }

async function byModel(key: string, s: Spec, config: SofaConfig, photos: { data: string; from: string }[]): Promise<Result> {
  const model = MODELS[key], fabrics = s.range === 'new' ? NEW_RANGE_FABRICS : OLD_RANGE_FABRICS, legs = LEGS[s.legs];
  const look = (f: (typeof fabrics)[number]) => ({ fabric: f.hex, kind: f.kind as Part['fabric'], leg: legs.leg, legFinish: legs.legFinish });
  const res: Result = { by: key, model, label: { opus: 'Opus 5.5', sonnet: 'Sonnet 5.5', haiku: 'Haiku 5.5' }[key]!, config, ok: false, error: null, rounds: [], cost: 0, code: null, parts: null, colours: null, bounds: null };
  const content: Anthropic.Beta.BetaContentBlockParam[] = [{ type: 'text', text: briefOf(s, config) }];
  for (const ph of photos) { content.push({ type: 'text', text: `A photo of ${ph.from} on the HomeLane Store:` }); content.push({ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: ph.data } }); }
  const messages: Anthropic.Beta.BetaMessageParam[] = [{ role: 'user', content }];
  for (let round = 0; round <= ROUNDS; round++) {
    const { msg, usage } = await ask(model, messages, `${key}:${s.id}`);
    messages.push({ role: 'assistant', content: msg.content as Anthropic.Beta.BetaContentBlockParam[] });
    const text = msg.content.filter((b): b is Anthropic.Beta.BetaTextBlock => b.type === 'text').map((b) => b.text).join('\n');
    const code = codeOf(text);
    let parts: Part[] | null = null, error: string | null = null;
    try { if (!code) throw new Error('no ```js block in the reply'); parts = runDesign(code, s, config, look(fabrics[0])); } catch (e) { error = (e as Error).message.slice(0, 400); }
    const bounds = parts ? IR.measure(parts) : null;
    res.rounds.push({ round, ok: !!parts, error, parts: parts?.length ?? 0, bounds, cost: +usage.cost.toFixed(4), out_tokens: usage.out });
    res.cost += usage.cost;
    if (parts) { res.code = code; res.parts = parts; res.bounds = bounds; res.ok = true; res.error = null; } else if (!res.ok) res.error = error;
    console.log(`  ${res.label} round ${round}: ${parts ? `${parts.length} parts, ${Math.round(bounds!.w)} x ${Math.round(bounds!.d)} x ${Math.round(bounds!.h)}` : `failed: ${error}`} ($${usage.cost.toFixed(3)})`);
    if (round === ROUNDS) break;
    // what it made, drawn, and how it compares with the size asked: fix it, once
    const asked = s.sizes[config]!;
    const fb: Anthropic.Beta.BetaContentBlockParam[] = [{ type: 'text', text: parts
      ? `Your sofa as V2 draws it: ${parts.length} parts, ${Math.round(bounds!.w)} wide x ${Math.round(bounds!.d)} deep x ${Math.round(bounds!.h)} high (asked: ${Math.round(asked.w)} x ${Math.round(asked.d)} x ${Math.round(asked.h)}). Its front, side and plan follow. Compare them with the store's photos and fix anything that reads wrong: proportions, a part floating or poking through another, missing cushions, arms, tufting, buttons or legs, anything outside the size. Reply with the whole function again in one \`\`\`js block.`
      : `It did not run: ${error}. Fix it and reply with the whole function again in one \`\`\`js block.` }];
    if (parts) for (const d of drawings(parts, s.name)) { fb.push({ type: 'text', text: `${d.view}:` }); fb.push({ type: 'image', source: { type: 'base64', media_type: 'image/png', data: d.png } }); }
    messages.push({ role: 'user', content: fb });
  }
  // every fabric of its range: its code run again with each, keeping only each part's colour (the shapes are the same)
  if (res.ok) res.colours = Object.fromEntries(fabrics.map((f) => { try { return [f.id, runDesign(res.code!, s, config, look(f)).map((p) => p.color ?? '')]; } catch { return [f.id, []]; } }));
  return res;
}

/** V1's design, live now, at the same configuration and in every fabric */
function v1(s: Spec, config: SofaConfig): Result {
  const fabrics = s.range === 'new' ? NEW_RANGE_FABRICS : OLD_RANGE_FABRICS, legs = LEGS[s.legs];
  const design = NEW_DESIGNS[s.id] ?? CLASSIC_DESIGNS[s.id];
  const run = (f: (typeof fabrics)[number]) => design!({ spec: s, config, size: s.sizes[config]!, look: { fabric: f.hex, kind: f.kind, leg: legs.leg, legFinish: legs.legFinish! } } as never) as Part[];
  const parts = run(fabrics[0]);
  return { by: 'v1', model: null, label: "V1's live design", config, ok: true, error: null, rounds: [], cost: 0, code: null, parts, bounds: IR.measure(parts),
    colours: Object.fromEntries(fabrics.map((f) => [f.id, run(f).map((p) => p.color ?? '')])) };
}

// --------------------------------------------------------------------------------------------------- the run --
fs.mkdirSync(OUT, { recursive: true });
const index: { run: string; at: string; rounds: number; designs: { id: string; name: string; design: string; range: string; config: SofaConfig; asked: { w: number; d: number; h: number }; fabrics: { id: string; name: string; collection: string; hex: string; kind: string }[]; results: { by: string; label: string; ok: boolean; error: string | null; cost: number; parts: number; bounds: { w: number; h: number; d: number } | null; rounds: Result['rounds'] }[] }[] } = { run: RUN, at: new Date().toISOString(), rounds: ROUNDS, designs: [] };
for (const id of DESIGNS) {
  const s = SOFAS.find((x) => x.id === id);
  if (!s) { console.log(`no sofa ${id}`); continue; }
  const config = configOf(s), fabrics = s.range === 'new' ? NEW_RANGE_FABRICS : OLD_RANGE_FABRICS;
  console.log(`${s.name} (${config}), ${fabrics.length} fabrics:`);
  const photos = await photosOf(s, config);
  const results: Result[] = [v1(s, config)];
  for (const key of PICK) {
    try { results.push(await byModel(key, s, config, photos)); }
    catch (e) { console.log(`  ${key}: stopped: ${(e as Error).message}`); results.push({ by: key, model: MODELS[key], label: key, config, ok: false, error: (e as Error).message, rounds: [], cost: 0, code: null, parts: null, colours: null, bounds: null }); }
  }
  fs.mkdirSync(path.join(OUT, id), { recursive: true });
  for (const r of results) fs.writeFileSync(path.join(OUT, id, `${r.by}.json`), JSON.stringify(r));
  index.designs.push({ id, name: s.name, design: s.design, range: s.range, config, asked: s.sizes[config]!, fabrics: fabrics.map(({ id: fid, name, collection, hex, kind }) => ({ id: fid, name, collection, hex, kind })),
    results: results.map((r) => ({ by: r.by, label: r.label, ok: r.ok, error: r.error, cost: +r.cost.toFixed(4), parts: r.parts?.length ?? 0, bounds: r.bounds, rounds: r.rounds })) });
  fs.writeFileSync(path.join(OUT, 'index.json'), JSON.stringify(index, null, 1));
}
console.log(`trial ${RUN}: $${runCost.toFixed(2)} on V2's key; designs/trials/${RUN}`);

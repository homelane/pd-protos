import { irOf } from './ir.ts';
const a = await irOf('HLS-FUR-0102-000156-039');
const e = a.ir!.parts.find((p) => p.shape === 'extrude')!;
console.log('profile', JSON.stringify(e.profile).slice(0, 500));
const t = a.ir!.parts.find((p) => p.shape === 'tube')!;
console.log('tube', JSON.stringify({ ...t, profile: undefined }).slice(0, 300));
const c = a.ir!.parts.find((p) => p.shape === 'cushion')!;
console.log('cushion keys', Object.keys(c).join(','), JSON.stringify(c).slice(0, 300));
for (const code of ['HLS-FUR-0096-000035-000', 'HLS-FUR-0102-000151-000']) { try { const k = await irOf(code); console.log(code, k.name, k.version.generator_key, k.ir?.parts.length, JSON.stringify(k.ir?.bounds)); } catch (e) { console.log(code, String(e).slice(0, 120)); } }

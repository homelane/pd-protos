// Seeds the controlled vocabulary from the catalogue KB ontology, then builds
// seven sample SKUs through the same code paths the creator uses (create,
// save, reference, extract, submit, publish). Sample values are illustrative
// and every sample SKU carries a reference that says so.

import { buildGeometry, getGenerator, type Evidence, type VersionBody } from '@sku/core';
import fs from 'node:fs';
import path from 'node:path';
import { SERVER_ROOT } from '../config.js';
import { db, one, rows } from '../db.js';
import { runExtraction } from '../services/extract/index.js';
import { INTERNALS_CATEGORY, STANDARD_INTERNALS } from './internals.js';
import { irToGlb, inspectGlb, scaleCheck } from '../services/glb.js';
import { colorResolver, createSku, loadVersion, runWorkflow, saveDraft, shadeColors, getSku } from '../services/repo.js';
import { storeBuffer } from '../services/storage.js';

const slug = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

interface VocabNode { id: string; label: string; type: string; category?: string; finish?: string }

// Approximate preview colours. The Core Finish Sheet is not digitised; these
// only make previews readable and are not a colour spec.
const PREVIEW_HEX: Record<string, string> = {
  'laminate-solid-suede-fluted': '#d9d3c7', 'laminate-print-textured': '#b89c7d', 'laminate-solid-textured': '#cfd2d4',
  'laminate-wooden-suede': '#a47a52', 'laminate-northern-lights-blue': '#3f5772', 'laminate-chalk-board': '#3a3d3f',
  'laminate-mahogany': '#6b3a2a', 'pu-flutera-classic': '#e8e2d6', 'pu-flutera-apex': '#d7cfc2', 'pu-flutera-arch': '#c9bfae',
  'pu-luna': '#eceae5', 'pu-aura': '#bfc6c9', 'pu-haveli': '#8a5a3c', 'pu-jharoka': '#6d7e74', 'membrane-innopan': '#e6e1d8',
  'membrane-renolite': '#d0c6b8', 'ral-ral-shade-range': '#9aa3ab', 'acrylic-high-gloss-acrylic': '#f5f2ec',
  'veneer-graine-g1-g5': '#9b7148', 'glass-cane-glass': '#c9b98f', 'glass-fluted-glass': '#a9c1cc', 'glass-tinted-glass': '#5f6b73',
  'glass-clear-glass': '#cfe3ea', 'mirror-plain-mirror': '#dfe7ea',
};

const NEW_FINISHES: [string, string][] = [['paint', 'Paint'], ['fabric', 'Fabric'], ['stone', 'Stone & quartz'], ['metal', 'Metal']];
const NEW_SHADES: [string, string, string, string][] = [
  ['prelam-frosty-white', 'prelam', 'Frosty White', '#f1f0ec'],
  ['prelam-walnut', 'prelam', 'Walnut', '#7a5238'],
  ['paint-brilliant-white', 'paint', 'Brilliant White', '#f7f6f2'],
  ['paint-warm-white', 'paint', 'Warm White', '#f3ede1'],
  ['paint-soft-grey', 'paint', 'Soft Grey', '#cfcdc8'],
  ['fabric-oatmeal', 'fabric', 'Oatmeal', '#cdbfa8'],
  ['fabric-charcoal', 'fabric', 'Charcoal', '#4a4b4f'],
  ['fabric-royal-navy', 'fabric', 'Royal Navy', '#2d3f66'],
  ['stone-white-quartz', 'stone', 'White Quartz', '#ecebe7'],
  ['stone-black-granite', 'stone', 'Black Granite', '#2a2a2c'],
  ['metal-matte-black', 'metal', 'Matte Black', '#2b2b2d'],
  ['metal-brushed-steel', 'metal', 'Brushed Steel', '#b7bbc0'],
];

export async function seedVocabulary() {
  const vocab = JSON.parse(fs.readFileSync(path.join(SERVER_ROOT, 'seed-assets/ontology-vocab.json'), 'utf8')) as { nodes: VocabNode[] };
  const of = (t: string) => vocab.nodes.filter((n) => n.type === t);

  await db.query(`insert into product_line values ('spacecraft-pro', 'Spacecraft-Pro', 'pl:spacecraft-pro'),
    ('traded', 'Traded goods', null), ('hl-furniture', 'HomeLane loose furniture', null), ('services', 'Ceilings & services', null)`);

  const insCat = async (code: string, name: string, parent: string | null, line: string | null, kind: string | null, ontology: string | null, order = 0) =>
    one(`insert into category (code, name, parent_id, product_line_code, default_kind, ontology_id, sort_order)
         values ($1, $2, (select id from category where code = $3), $4, $5, $6, $7)`, [code, name, parent, line, kind, ontology, order]);

  await insCat('modular', 'Modular (Spacecraft-Pro)', null, 'spacecraft-pro', 'parametric', null, 1);
  for (const c of of('Category')) {
    const code = slug(c.id.replace(/^cat:/, ''));
    await insCat(code, c.label, 'modular', 'spacecraft-pro', 'parametric', c.id);
    for (const sc of of('Subcategory').filter((x) => x.category === c.label))
      await insCat(`${code}.${slug(sc.label)}`, sc.label, code, 'spacecraft-pro', 'parametric', sc.id);
  }
  const groups: [string, string, string, string, [string, string][]][] = [
    ['ceiling', 'Ceilings', 'services', 'hosted', [['false-ceiling', 'False ceilings'], ['wall-panelling', 'Wall panelling']]],
    ['appliances', 'Appliances', 'traded', 'fixed', [['built-in-ovens', 'Built-in ovens'], ['microwaves', 'Microwaves'], ['refrigerators', 'Refrigerators'],
      ['hobs', 'Hobs'], ['chimneys', 'Chimneys'], ['dishwashers', 'Dishwashers'], ['washing-machines', 'Washing machines']]],
    ['furniture', 'Loose furniture', 'hl-furniture', 'fixed', [['sofas', 'Sofas'], ['dining-tables', 'Dining tables'], ['coffee-tables', 'Coffee tables'],
      ['beds', 'Beds'], ['chairs', 'Chairs'], ['lighting', 'Lighting'], ['decor', 'Décor']]],
    ['surfaces', 'Surfaces', 'services', 'surface', [['paint', 'Paint'], ['wallpaper', 'Wallpaper'], ['flooring', 'Flooring'], ['tiles', 'Tiles']]],
  ];
  for (const [i, [code, name, line, kind, subs]] of groups.entries()) {
    await insCat(code, name, null, line, kind, null, i + 2);
    for (const [sc, sn] of subs) await insCat(`${code}.${sc}`, sn, code, line, code === 'ceiling' && sc === 'wall-panelling' ? 'parametric' : kind, null);
  }

  for (const m of of('Material')) await one(`insert into material values ($1, $2, 'board', $3)`, [slug(m.label), m.label, m.id]);
  await one(`insert into material values ('gypsum', 'Gypsum board', 'gypsum', null)`);
  for (const f of of('Finish')) await one(`insert into finish values ($1, $2, $3)`, [slug(f.label), f.label, f.id]);
  for (const [c, n] of NEW_FINISHES) await one(`insert into finish values ($1, $2, null)`, [c, n]);
  for (const sh of of('Shade')) {
    const code = slug(sh.id.replace(/^shade:/, ''));
    await one(`insert into shade (code, finish_code, name, preview_hex, ontology_id) values ($1, $2, $3, $4, $5)`,
      [code, slug(sh.finish!), sh.label, PREVIEW_HEX[code] ?? null, sh.id]);
  }
  for (const [c, f, n, hex] of NEW_SHADES) await one(`insert into shade (code, finish_code, name, preview_hex) values ($1, $2, $3, $4)`, [c, f, n, hex]);
  for (const h of of('Hardware')) await one(`insert into hardware values ($1, $2, $3)`, [slug(h.label), h.label, h.id]);

  await insCat(INTERNALS_CATEGORY, 'Wardrobe Internals', 'bedroom-wardrobe', 'spacecraft-pro', 'hosted', null).catch(() => undefined);
  await db.query(`insert into interface_type (code, name, description, spec_keys) values
    ('bay.wardrobe', 'Wardrobe bay', 'The inside of one wardrobe bay, which internals fit into', '{w_mm,h_mm,d_mm}')
    on conflict (code) do nothing`);
  await db.query(`insert into interface_type (code, name, description, spec_keys) values
    ('cutout.built-in-oven', 'Built-in oven niche', 'Opening a built-in oven or microwave slides into', '{w_mm,h_mm,d_mm}'),
    ('cutout.hob', 'Hob cutout', 'Hole a hob drops into, cut in the worktop', '{w_mm,d_mm}'),
    ('cutout.sink', 'Sink cutout', 'Hole an inset sink drops into', '{w_mm,d_mm}'),
    ('niche.refrigerator', 'Refrigerator niche', 'Space a free-standing fridge slots into between units', '{w_mm,h_mm,d_mm}')`);
}

// ------------------------------------------------------------ sample SKUs --

const ACTOR = 'seed';

async function sampleReference(skuId: string, title = 'Sample data: illustrative values, not from a real spec sheet', text?: string) {
  let assetId: string | null = null;
  if (text) assetId = (await storeBuffer(Buffer.from(text, 'utf8'), `${slug(title)}.txt`, 'text/plain')).id;
  return (await one<{ id: string }>(
    `insert into reference_doc (sku_id, asset_id, ref_type, title, source_path, added_by) values ($1, $2, 'sample', $3, $4, $5) returning id`,
    [skuId, assetId, title, assetId ? null : 'seed/sample-data', ACTOR]))!.id;
}

const manual = (field_path: string, value: unknown, reference_id: string, locator = 'Sample data'): Evidence => ({
  field_path, value, reference_id, locator, method: 'manual', confidence: 'high', confirmed_by: ACTOR,
});

type Edit = (body: VersionBody) => void;

async function build(
  input: Parameters<typeof createSku>[0],
  edit: (ctx: { ref: string; skuId: string }) => Edit,
  finish: 'draft' | 'in_review' | 'published' = 'published',
) {
  const skuId = await createSku(input, ACTOR);
  const ref = await sampleReference(skuId);
  const sku = await getSku(skuId);
  const vid = (await one<{ id: string }>(`select id from sku_version where sku_id = $1`, [skuId]))!.id;
  const v = await loadVersion(vid);
  edit({ ref, skuId })(v);
  await saveDraft(vid, { name: sku.name, category_code: sku.category_code, brand: sku.brand, product_line_code: sku.product_line_code }, v, ACTOR);
  if (finish !== 'draft') await runWorkflow('submit', vid, ACTOR, 'Sample SKU');
  if (finish === 'published') await runWorkflow('publish', vid, ACTOR, 'Sample SKU');
  return { skuId, vid, ref };
}

function slot(body: VersionBody, key: string, shade: string, options?: { finish_code: string; shade_code: string | null }[]) {
  const s = body.slots.find((x) => x.slot_key === key);
  if (!s) return;
  s.default_shade_code = shade;
  if (options) s.options = options;
}

function setDefault(body: VersionBody, key: string, value: number | string | boolean) {
  const p = body.parameters.find((x) => x.key === key);
  if (p) p.default_value = value;
}

async function seedSamples() {
  await build({ code: 'MOD-KBU-600', name: 'Kitchen base unit, 3 drawers, handleless', kind: 'parametric', category_code: 'kitchen.kitchen-new-modules', generator_key: 'modular.baseUnit@1' },
    ({ ref }) => (b) => {
      b.label = 'V1 2026';
      b.pricing_model = 'per_length'; b.pricing = { rate_per_rft: 0 }; // value removed for the public copy
      b.evidence.push(manual('pricing', b.pricing, ref));
      slot(b, 'shutter', 'laminate-northern-lights-blue');
      slot(b, 'worktop', 'stone-white-quartz');
      slot(b, 'carcass', 'prelam-frosty-white');
      b.hardware = [{ hardware_code: 'blum', component: 'Drawer runner', qty_rule: '1 pair per drawer' }];
      b.placement = { clearance_mm: { front: 900 }, snap: 'wall-back' };
    });

  await build({ code: 'MOD-TOH-600', name: 'Tall oven housing unit', kind: 'parametric', category_code: 'kitchen.kitchen-new-modules', generator_key: 'modular.tallUnit@1' },
    ({ ref }) => (b) => {
      b.label = 'V1 2026';
      b.pricing_model = 'per_length'; b.pricing = { rate_per_rft: 0 }; // value removed for the public copy
      b.evidence.push(manual('pricing', b.pricing, ref));
      slot(b, 'shutter', 'pu-luna');
      slot(b, 'carcass', 'prelam-frosty-white');
      b.hardware = [{ hardware_code: 'hettich', component: 'Hinge', qty_rule: '2 per shutter' }];
      b.placement = { clearance_mm: { front: 900 }, snap: 'wall-back' };
    });

  await build({ code: 'MOD-WRD-HL18', name: 'Hinged wardrobe with loft, 1800', kind: 'parametric', category_code: 'bedroom-wardrobe.hinged-wardrobes', generator_key: 'modular.wardrobe@1' },
    ({ ref }) => (b) => {
      b.label = 'V3';
      b.pricing_model = 'per_length'; b.pricing = { rate_per_rft: 0 }; // value removed for the public copy
      b.evidence.push(manual('pricing', b.pricing, ref));
      slot(b, 'shutter', 'laminate-wooden-suede');
      slot(b, 'carcass', 'prelam-frosty-white');
      b.hardware = [{ hardware_code: 'hettich', component: 'Soft-close hinge', qty_rule: '3 per shutter' }];
    });

  await build({ code: 'FC-PER-COVE', name: 'Peripheral false ceiling with cove light', kind: 'hosted', category_code: 'ceiling.false-ceiling', generator_key: 'ceiling.falseCeiling@1' },
    ({ ref }) => (b) => {
      b.pricing_model = 'composite';
      b.pricing = { terms: [
        { label: 'Gypsum ceiling', metric: 'area_sqft', rate: 0 },
        { label: 'Cove with LED strip', metric: 'cove_rft', rate: 0 },
        { label: 'Downlight point', metric: 'lights', rate: 0 },
      ] };
      b.evidence.push(manual('pricing', b.pricing, ref));
      slot(b, 'ceiling', 'paint-brilliant-white');
      b.placement = { host: 'room.ceiling' };
    });

  await build({ code: 'APL-OVN-60S', name: 'Built-in oven 60 cm (sample)', kind: 'fixed', category_code: 'appliances.built-in-ovens', generator_key: 'proxy.appliance@1', brand: 'Sample brand' },
    ({ ref }) => (b) => {
      b.width_mm = 595; b.depth_mm = 548; b.height_mm = 595;
      b.mount = 'hosted';
      b.pricing_model = 'fixed'; b.pricing = { mrp: 0 }; // value removed for the public copy
      b.interfaces = [{ interface_code: 'cutout.built-in-oven', role: 'requires', spec: { w_mm: 560, h_mm: 585, d_mm: 550 } }];
      b.evidence.push(manual('width_mm', 595, ref), manual('depth_mm', 548, ref), manual('height_mm', 595, ref),
        manual('pricing', b.pricing, ref), manual('interface.cutout.built-in-oven.requires', b.interfaces[0].spec, ref),
        manual('spec.capacity_l', 71, ref));
      b.placement = { host: 'modular:tallUnit', clearance_mm: { top: 5 } };
    }, 'in_review');

  // The sofa goes through the real no-AI extractor on a sample spec text,
  // so its values arrive unconfirmed, the way they will in practice.
  const sofa = await createSku({ code: 'LF-SOF-3S', name: 'Three-seater sofa, track arms (sample)', kind: 'fixed', category_code: 'furniture.sofas', generator_key: 'proxy.sofa@1', brand: 'Sample brand' }, ACTOR);
  await sampleReference(sofa, 'Sample spec text: three-seater sofa',
    'Three-seater sofa, track arms, solid wood legs.\nOverall dimensions (W x D x H): 2100 x 900 x 820 mm. Seat height 430 mm.\nMRP ₹98,000 inclusive of taxes. Weight 62 kg.\nPackaging dimensions: 2200 x 1000 x 900 mm.');
  const sofaV = (await one<{ id: string }>(`select id from sku_version where sku_id = $1`, [sofa]))!.id;
  const ex = await runExtraction(sofaV, 'heuristic');
  const sv = await loadVersion(sofaV);
  for (const f of ex.fields) {
    if (f.field_path === 'width_mm') sv.width_mm = Number(f.value);
    if (f.field_path === 'depth_mm') sv.depth_mm = Number(f.value);
    if (f.field_path === 'height_mm') sv.height_mm = Number(f.value);
    if (f.field_path === 'pricing.mrp') sv.pricing = { mrp: Number(f.value) };
    sv.evidence.push({ field_path: f.field_path === 'pricing.mrp' ? 'pricing' : f.field_path, value: f.field_path === 'pricing.mrp' ? { mrp: f.value } : f.value,
      reference_id: f.reference_id, locator: f.locator, quote: f.quote, method: 'heuristic', confidence: f.confidence, agent_run_id: ex.agent_run_id });
  }
  sv.pricing_model = 'fixed';
  slot(sv, 'upholstery', 'fabric-oatmeal');
  slot(sv, 'legs', 'veneer-graine-g1-g5');
  const sofaSku = await getSku(sofa);
  await saveDraft(sofaV, { name: sofaSku.name, category_code: sofaSku.category_code, brand: sofaSku.brand }, sv, ACTOR);
  // A baked model stands in for a vendor GLB, so the scale check has something to check.
  const colors = await shadeColors();
  const ir = buildGeometry(sv)!;
  const glb = Buffer.from(await irToGlb(ir, colorResolver(sv.slots, colors), 'LF-SOF-3S'));
  const info = await inspectGlb(glb);
  const asset = await storeBuffer(glb, 'lf-sof-3s-baked.glb', 'model/gltf-binary', { ...info });
  await db.query(`insert into sku_version_asset (version_id, role, asset_id) values ($1, 'model', $2)`, [sofaV, asset.id]);
  const check = scaleCheck(info, { w: sv.width_mm, h: sv.height_mm, d: sv.depth_mm }, 0);
  await db.query(`update sku_version set geometry = $2 where id = $1`, [sofaV, { model: { asset_id: asset.id, storage_key: asset.storage_key, ...check } }]);

  await build({ code: 'SRF-PNT-WW', name: 'Warm white wall paint, matt', kind: 'surface', category_code: 'surfaces.paint', generator_key: 'surface.swatch@1' },
    ({ ref }) => (b) => {
      b.pricing_model = 'per_area'; b.pricing = { rate_per_sqft: 0 }; // value removed for the public copy
      b.evidence.push(manual('pricing', b.pricing, ref));
      slot(b, 'surface', 'paint-warm-white', [{ finish_code: 'paint', shade_code: null }]);
    }, 'draft');

  // A draft left incomplete on purpose, so the checklist has something to show.
  await build({ code: 'APL-FRG-BF', name: 'Refrigerator, bottom freezer (sample)', kind: 'fixed', category_code: 'appliances.refrigerators', generator_key: 'proxy.appliance@1', brand: 'Sample brand' },
    ({ ref }) => (b) => {
      setDefault(b, 'appliance', 'refrigerator');
      setDefault(b, 'fridge_layout', 'bottom_freezer');
      b.width_mm = 700; b.height_mm = 1850;
      b.evidence.push(manual('width_mm', 700, ref), manual('height_mm', 1850, ref));
      b.interfaces = [{ interface_code: 'niche.refrigerator', role: 'requires', spec: { w_mm: 720, h_mm: 1900 } as Record<string, number> }];
    }, 'draft');

  for (const spec of STANDARD_INTERNALS) {
    await build({ code: spec.code, name: spec.name, kind: 'hosted', category_code: INTERNALS_CATEGORY, generator_key: spec.generator_key, param_defaults: spec.params },
      ({ ref }) => (b) => {
        b.pricing_model = 'composite';
        b.pricing = spec.pricing;
        b.hardware = spec.hardware;
        b.evidence.push(manual('pricing', b.pricing, ref));
        b.placement = { host: 'bay.wardrobe' };
      });
  }

  void getGenerator;
}

/** The sample SKUs, live without a Category checker (maker-checker applies to everything else). */
export async function seedSampleSkus() {
  await db.query(`select set_config('sku.seeding', 'on', false)`);
  try { await seedSamples(); } finally { await db.query(`select set_config('sku.seeding', 'off', false)`); }
  return rows<{ state: string; n: number }>(`select state, count(*)::int n from sku_version group by state order by state`);
}

export async function seed() {
  await seedVocabulary();
  return seedSampleSkus();
}

/** A new, empty database: the base schema, then the vocabulary (finishes, materials, categories, shades), then every
 *  migration, then the sample SKUs. The vocabulary comes before the migrations because some of them add rows that
 *  refer to it (010's paint shades need the paint finish the vocabulary adds); the samples come after, built on the
 *  full schema (maker-checker, presets, site work). The server's first start and npm run db:reset both use it. */
export async function buildFresh(applySchema: () => Promise<void>, migrate: () => Promise<string[]>) {
  await applySchema();
  await seedVocabulary();
  const applied = await migrate();
  return { applied, versions: await seedSampleSkus() };
}

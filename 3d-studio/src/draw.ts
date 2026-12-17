// Bought items drawn to look like the real product, on Claude: the 3D platform's non-modular route (docs/3d-platform.md,
// section 5), run by V2's server so the 3D screen and the script do the same thing and get the same result (PD, 14 Nov
// 2026: what a pass learns "should already be baked into the tools ... Even if I run the same activity there directly,
// I get the same output"). It began as designs/scripts/photo-3d.ts (TVs, then ovens, then the detail pass); the script now
// asks this server for a run.
//
// For each item, Claude reads its photos in V2's catalogue and what its listing states, and sets a design type's settings
// (DESIGNS below says what each draws and the rules it keeps). It sees the item's current render when it is on that
// design type already, and starts from its settings. V2's code draws the model from the settings; Claude compares the
// renders (front, three-quarter, side) with the photos and corrects them, at most four rounds, then says what matches
// and what the design type can't show. Claude never draws a mesh: its settings are data, held to the design type's
// ranges. An item that states no size gets one from Claude, said as assumed; with no photo in V2, Claude works from what
// it knows of the exact model named, and says so.
// What the passes learned, kept here: one tool call answered at a time (every tool_use gets a tool_result), no forced
// tool choice, renders at 800 x 600, the current render shown first, the larger model (Opus) by default.
// A run proposes nothing by itself: its results become a change set in New only when a person asks (the same change
// set a person makes), checked and published as any other. Every call's cost goes to .data/3d-spend.jsonl; a run stops
// at its cap.
import fs from 'node:fs';
import path from 'node:path';
import { usageOf, type ModelPort } from './claude.ts';
import { getGenerator, measure, type GeometryIR, type ParamValue, type Part } from '../geometry/index.ts';
import { renderPng } from './render.ts';

type CreateParams = Parameters<ModelPort['create']>[0];

/** what each design type draws and the rules it keeps, for Claude, and the items it is for */
export const DESIGNS: Record<string, { label: string; what: string; rules: string; for: (category: string, name: string) => boolean }> = {
  'appliance.tv@1': {
    label: 'TV',
    for: (c) => /^appliances\.televisions/.test(c),
    what: 'a television: a flat panel (its bezels at the top and sides, a deeper bottom bezel or chin with a logo, the slim panel and a housing behind it) or a Frame TV (a picture-frame rail round the screen); and its stand: two blade feet near the ends, a pedestal in the middle, or none',
    rules: 'The screen is always drawn dark glass, a TV switched off (HomeLane\'s rule: never draw the picture on it). Read sizes in proportion to the stated width (a 55 inch TV is about 1,230 mm wide; a bezel a few mm). Say whether the stated height takes in the stand: a listing\'s height with the stand is the panel\'s height plus the stand\'s.',
  },
  'appliance.oven@1': {
    label: 'Oven, microwave or OTG',
    // (a built-in oven filed under appliances.oven, and an air fryer oven, too: 16 Nov 2026)
    for: (c, n) => /^appliances\.(microwaves|built-in-ovens|oven)\b/.test(c) || (/^appliances\.small/.test(c) && /\bOTG\b|toaster grill|oven toaster|air fryer oven/i.test(n)),
    what: 'a built-in oven, a microwave or an oven toaster grill (OTG): built in (a fascia, the body going into the cabinet) or on the counter (a body on feet); the door with a window into the dark cavity, or a mirror door; bands of steel across the door; the controls as a strip along the top or a column at the right, with a display, knobs and touch buttons; the handle (a bar across the top of the door, a bar down its side by the controls, a recess, or none); side vents; a logo',
    rules: 'Draw the door\'s window as the dark cavity seen through glass, never the food in a photo. A built-in\'s stated size is its fascia\'s. Read the controls\' size in proportion to the stated width (a built-in oven is about 595 mm wide; its control strip about 80 to 110 mm high).',
  },
  'appliance.fridge@1': {
    label: 'Refrigerator',
    for: (c) => /^appliances\.refrigerators/.test(c),
    what: 'a refrigerator: its doors (one door; the freezer door over or under the fridge door; French doors over a freezer drawer; or side by side, the freezer on the left) with the dark gap between them, their colour, finish and rounded edges; the handles (bars on stand-offs by each opening edge, a pocket groove, a lip down the edge, a recess where the doors meet, or none); a water or ice dispenser\'s dark well; a display (on the door or over the dispenser, lit digits on dark glass); the base grille; hinge caps on top; a logo',
    rules: 'Read the freezer\'s share from the photos (the split between the doors as a % of the height, or of the width side by side). Read the handles\' kind and length off the photos; a bar stands proud of the door. Colours are the doors\' and the cabinet sides\' own (a steel look is a mid grey, not white). Read the dispenser\'s and the display\'s size in proportion to the stated width.',
  },
  'appliance.washer@1': {
    label: 'Washing machine or dryer',
    for: (c) => /^appliances\.washing-machines/.test(c),
    what: 'a washing machine, washer dryer or dryer: front load (the round door with its ring, the dark tinted glass and the steel drum behind it, a recess or bar handle, the service hatch at the bottom left) or top load (a lid, with or without a glass window, and the console raised at the back); the console (on a front load the strip across the top: the detergent drawer at its left, the programme dial with or without a ring, a display with lit digits, touch buttons); the body, its front panel and top, their colours and finish; a kick plate; a logo',
    rules: 'Read the door\'s size as a % of the width and its centre\'s height off the photos (a front load\'s door is most of its width). A washer\'s stated size is the cabinet\'s; a top load\'s height takes in its console. Colours are the body\'s own (a dark silver or "black steel" front is a dark grey; a white one is a warm off-white, never pure white), and the front panel only differs from the body where the photos show it. Draw the glass as tinted and dark, never the clothes in a photo.',
  },
  'appliance.dishwasher@1': {
    label: 'Dishwasher',
    for: (c) => /^appliances\.dishwashers/.test(c),
    what: 'a dishwasher: free standing (a worktop over the body, the door with its control strip across the top), semi-integrated (the control strip showing over a kitchen panel) or fully integrated (a kitchen panel alone, its controls hidden on the door\'s top edge); the door\'s colour, finish and rounded edges; the control strip\'s display with lit digits, buttons and a dial; the handle (a bar across the door on stand-offs, a pocket groove, a recess under the strip, a dark glass panel set into the strip holding the display and keys with a pull tray under it, or none); the kick plate; a logo',
    rules: 'Read the kind off the name and the photos: "fully integrated" is a panel alone, "semi-integrated" shows its control strip, "free standing" has its own worktop and sides. An integrated one\'s door is the kitchen panel: give it a plain cabinet colour (a warm grey or wood tone, never pure white) unless the photos show one. A steel look is a mid grey, not white. A dishwasher\'s stated size is its body\'s (most are 600 wide, 820 to 850 high).',
  },
  'appliance.chimney@1': {
    label: 'Kitchen chimney',
    // (a hob filed under chimneys is a hob: 16 Nov 2026)
    for: (c, n) => /^appliances\.chimneys/.test(c) && !/\bhob\b|burner|cook ?top|induction/i.test(n),
    what: 'a kitchen chimney (cooker hood) on the wall: a pyramid (a canopy tapering up to the stack), a T or box hood (a flat canopy under a straight stack), or an angled filterless hood (a slanted glass or steel face leaning back to the wall); the stack (a box, or a tall flat panel standing upright with the duct hidden behind it) and its width and depth; vent grilles on the stack\'s front or sides; a glass band across the canopy\'s front; a glass panel over the canopy standing out past it; the controls (and whether at the left, centre or right) (touch keys, push buttons, a slider, keys with a display) on the canopy\'s front, its side or the angled face (low or along its top); lights and baffle filters underneath; a logo (left, centre, right or on the stack)',
    rules: 'A chimney\'s stated height takes in its stack. Read the kind off the photos (a slanted black glass face is angled; "filterless" in the name is too). Read the stack\'s width as a % of the hood\'s. A steel look is a mid grey, black glass near black.',
  },
  'appliance.hob@1': {
    label: 'Hob or cooktop',
    for: (c, n) => /^appliances\.hobs/.test(c) || (/^appliances\./.test(c) && /\bhob\b|\d\s*burner|cook ?top/i.test(n) && !/chimney|\bhood\b/i.test(n)),
    what: 'a hob or cooktop: built into the counter (its body under it) or a free-standing cooktop on the counter (its steel body showing, on feet, the knobs often on its front); the top (black or coloured toughened glass, or steel), rectangular or shaped (its edges curving round each burner), with its corners and an optional steel frame; gas burners (one to five, in a row, two by two, round a big wok burner, or three in a shallow triangle with the middle one set back; black, brass or steel caps; a dish under each in its colour; which one is big and which a small simmer burner) or induction zones; the pan supports (square cast iron over each burner, a round ring on fingers over each, one across all, thin wire, or none); the knobs (along the front, in a column at the right, on the body\'s front, grouped at the front right, or touch keys; chrome rims round them); a logo',
    rules: 'Count the burners off the photos and the name ("3 burner", "1 cooking zone"). A hob\'s stated height takes in the body under the counter and the pan supports over the top. Black glass is near black (#15171a or so), never pure black; brass caps are a warm gold.',
  },
  'appliance.sink@1': {
    label: 'Kitchen sink',
    for: (c) => /^appliances\.sinks/.test(c),
    what: 'a kitchen sink: its bowls (one, two equal, or one and a half), which side a bowl and a half\'s big bowl is on, a drainboard at the left or right with its ribs, a colander basket in the bowl, the rim\'s outside corners, the material (stainless steel or quartz/granite composite) and its colour and finish, the rim\'s width, the bowls\' inside corners, a tap hole, the waste in each bowl, a lid or board',
    rules: 'A sink\'s stated size is its outside: the width and depth of its rim and the bowl\'s depth. Read the bowls and drainboard off the photos and the name ("single bowl with drainboard", "FS 1816" is 18 x 16 inches). Brushed steel is a light grey, quartz its own colour (grey, black, white-ish are warm, never pure white).',
  },
  'appliance.purifier@1': {
    label: 'Water purifier',
    for: (c) => /^appliances\.water-purifiers/.test(c),
    what: 'a water purifier on the wall: the body (squared or rounded) and its front panel in a second colour, the tank window (in the front or side) with the water seen in it, a row of status lights or a display, the dispensing tap or two side by side (normal and hot; a lever, a push button, a paddle pushed with a glass, or a spout, each in its colour) over a drip tray, a lit bar along the lower front, a top cover, a logo',
    rules: 'A purifier\'s stated size is its body\'s with the tap. Check the stated width against the photos: a listing\'s "L x W x H" often means width x depth x height, so if the stated width looks like the depth, say so in what you can\'t show (the model is drawn to the stated size). Read the tap\'s height off the photos. White bodies are a warm off-white. If the item is not a wall purifier at all (an under-sink RO system with a separate tank), say so in what you can\'t show.',
  },
  'appliance.countertop@1': {
    label: 'Countertop appliance',
    // (PD, 16 Nov 2026: "Fix the pending items": the store's small appliances an OTG's type doesn't draw)
    for: (c, n) => /^appliances\.small/.test(c) && !/\bOTG\b|toaster grill|oven toaster|air fryer oven/i.test(n),
    what: 'a small appliance on the counter: a box (an air fryer and its pull-out drawer, an electric tandoor, a dough kneader, a waste recycler), a motor base with a jar on it (a mixer grinder, a juicer and its hopper), a kettle on its base, or a hand blender on its stand; its controls (a display, a dial or buttons, on top or the front), a window, the jar and lid, a logo',
    rules: 'Read the shape off the name and photos: a mixer grinder or juicer is a base with a jar (count the jars standing beside it in the photo, at most 3), a kettle is a kettle, a hand blender a stick, an air fryer a box with its drawer. The stated size takes in the whole (a jar on its base included). Clear jars are glass; steel jars metal.',
  },
  'appliance.geyser@1': {
    label: 'Water heater (geyser)',
    for: (c) => /^appliances\.geysers/.test(c),
    what: 'a water heater (geyser) on the wall: its body (square with rounded edges, a round drum facing out, vertical and taller than wide, or an upright cylinder with caps top and bottom), the front\'s second colour (a band, a full-height panel, a panel set in from the edges with its top rounded, or a disc), a temperature knob or a display or lights, the inlet and outlet pipes under it, a logo',
    rules: 'A geyser\'s stated size is its body\'s with the pipes. Read the shape off the photos and the name ("square", "vertical"). If the stated size doesn\'t fit the shape (a vertical one shorter than it is wide), say so in what you can\'t show. White bodies are a warm off-white, never pure white.',
  },
  'furniture.diningSet@1': {
    label: 'Dining set',
    for: (c, n) => /^furniture\.dining-tables/.test(c) && /\bset\b|\bkit\b|bench/i.test(n),
    what: 'a dining set: the table (on four legs, a central pedestal, slanted metal trestles, metal end frames, twin pedestals, a rod cage or a metal frame; its top rectangular, rounded, round or oval, in wood, marble, stone, glass or paint) and its chairs round it (a wooden cut-out chair, an upholstered Parsons chair, a metal-frame chair with pads, or a slatted wooden chair; their upholstery and frame colours) and a bench along one side if the set has one',
    rules: 'The stated size is the table\'s; the chairs stand round it. Read the seats off the name ("6 Seater") and whether one side is a bench ("1+2+Bench"). Marble is usually a white or grey with a little warmth, never pure white; a black marble near black. Read the chairs off the photos: their back, their upholstery colour, their legs.',
  },
  'furniture.storeTable@1': {
    label: 'Table',
    for: (c) => /^furniture\.(dining-tables|coffee-tables|side-tables)/.test(c),
    what: 'a coffee, side or dining table: its top (rectangular, rounded, round or oval; wood, marble, stone, glass or painted; its thickness) and how it is built underneath (four legs straight, tapered, turned or splayed with an apron; a central pedestal with a round or cross foot; a box with drawers on a plinth or legs; a pebble; a stone top in a metal frame; a wood shelf; nesting tables; a slab on blocks; a C-frame; crossed metal legs; splayed legs with metal tips; bent glass; a tripod of boards; a rod cage; twin fluted pedestals; metal end frames; slanted trestles)',
    rules: 'Built to the stated size. Pick the way it is built that is nearest the photos, then its top\'s shape and colours: wood tones are browns (honey, walnut, dark oak), marble a white or grey with warmth, never pure white. A coffee "set" with stools: draw the table.',
  },
  'light.store@1': {
    label: 'Light',
    for: (c) => /^(furniture|decor)\.lighting/.test(c),
    what: 'a light: a recessed slim panel (round or square), a surface ceiling light (round drum or square box), a recessed COB downlight (its trim ring, deep reflector cone in black, chrome or rose gold, the heat sink above), a wall light (two tulip shades on curved arms, a glass globe on an arm, or a box lit up and down), a track spot (a cylinder head, or a folding laser bar), or a table lamp; its body colour, its metal or reflector colour, the light\'s colour',
    rules: 'Built to the stated size. The light colour follows the name: warm white (2700 to 3000 K) a warm cream, natural white (4000 K) a soft white, cool white (6000 to 6500 K) a faint blue white. A downlight\'s reflector colour is its accent (black near black, chrome a light grey, rose gold a warm copper).',
  },
  'wall.cladding@1': {
    label: 'Wall cladding',
    for: (c) => /^decor\.wall-cladding/.test(c),
    what: 'a wall cladding piece as it is sold (a strip, a panel or a tile), its face: flutes, ribs, planks, mirror squares, a jali lattice, mosaic blocks, metal inlay lines, or a relief (arches, box grooves, a floral, a slant, a grid, a weave), or plain (stone, marble or wood look); its main and second colours, finish, the spacing of its motif and how far it stands out',
    rules: 'Built to the stated size: one piece. A piece narrower than 500 mm (a strip, a 300 mm tile) is shown laid beside copies of itself to about 600 mm, as on a wall: that is the drawing, not a wrong width (the size check measures the one piece). Read the face off the photos or the name: E3 charcoal panels are fluted strips; "Linear Rib" ribs; "Decorative Planks" planks; F-series names are reliefs (Arch Play arches, Box Groove box grooves, Floral Sync floral, Slant Play slant, Grid Aura grid, Linear Drift ribs, Serene Geometry a grid); Aurea TP111 a smooth panel with metal inlay lines (its second colour the metal, Gold, Silver or Copper); "Jali" a lattice; "3D Mozaic" mosaic. The colour follows the name (German Oak, Burma Teak, Beige, Grey, Green, Charcoal). A wood name is a wood finish.',
  },
  'wall.wallpaper@1': {
    label: 'Wallpaper',
    for: (c) => /^decor\.wallpapers/.test(c),
    what: 'a wallpaper sample: its ground colour, its pattern (damask, floral, botanical leaves, a diamond lattice, hexagons, stripes with their share, chevron, plain or textured with its grain across or up, abstract, kids, chinoiserie, brick, basketweave, soft dots, marble bands, patchwork tiles) in one or two colours, the size of its motif, its print (flat, metallic or raised), and its ground (even, or mottled and distressed)',
    rules: 'Read the pattern and colours off the photos, or the name with none ("Damask Silver": a damask in silver on a light ground, metallic; "Floral Grey"; "Plain & Textures White": texture on a warm off-white; "Kids / Nursery"). Never pure white: a white paper is a warm off-white. The motif size is one repeat across, in mm (a damask about 250 to 400, a small floral 120 to 200).',
  },
};
/** the design type Claude draws an item on, by its category (and name), or null when none is for it yet */
export const designFor = (category: string, name: string) => Object.keys(DESIGNS).find((k) => DESIGNS[k].for(category, name)) ?? null;

export const MODELS: Record<string, string> = { opus: 'claude-opus-5-5', sonnet: 'claude-sonnet-5-5' };
/** about what one item costs, from the passes so far (one or two rounds, six photos and three renders) */
export const COST_PER_ITEM: Record<string, number> = { opus: 0.07, sonnet: 0.045 };
export const ROUNDS = 4, RW = 800, RH = 600;

export interface PhotoItem {
  sku_id: string; code: string; name: string; category: string;
  size: { width_mm: number; depth_mm: number; height_mm: number } | null;
  evidence: { quote: string; locator?: string; field_path?: string }[];
  photos: Buffer[];
  generator: string | null;
  /** its settings now (every parameter's value) */
  params: Record<string, ParamValue>;
}
export interface PhotoResult {
  code: string; sku_id: string; name: string; design: string; photos: number;
  size: PhotoItem['size']; assumed_size: PhotoItem['size'];
  params: Record<string, ParamValue>; seen: string; done: { matches: string; cannot_show: string } | null;
  rounds: { params: Record<string, ParamValue>; seen: string; cost: number }[]; cost: number; error?: string;
}

const r4 = (x: number) => Math.round(x * 10000) / 10000;
const img = (png: Uint8Array | Buffer, type: 'image/png' | 'image/jpeg') => ({ type: 'image' as const, source: { type: 'base64' as const, media_type: type, data: Buffer.from(png).toString('base64') } });
const colourOf = (p: Part) => p.color ?? '#888888';
export const spent = (ledger: string) => (fs.existsSync(ledger) ? fs.readFileSync(ledger, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l) as { cost: number }).reduce((a, x) => a + x.cost, 0) : 0);

/** the model drawn from a design type's settings, at the item's stated size (or the one Claude gave) */
export function drawOn(design: string, it: Pick<PhotoItem, 'size'>, params: Record<string, ParamValue>): GeometryIR {
  const gen = getGenerator(design)!;
  const at = Object.fromEntries(gen.params.map((p) => [p.key, params[p.key] ?? p.default_value])) as Record<string, ParamValue>;
  const sz = it.size ?? { width_mm: Number(params.width_mm) || 0, depth_mm: Number(params.depth_mm) || 0, height_mm: Number(params.height_mm) || 0 };
  const out = gen.build({ params: at, dims: { w: sz.width_mm, d: sz.depth_mm, h: sz.height_mm } } as never);
  return { ...out, bounds: measure(out.parts) } as GeometryIR;
}

function toolsFor(design: string): CreateParams['tools'] {
  const gen = getGenerator(design)!, props: Record<string, unknown> = {};
  for (const p of gen.params) {
    props[p.key] = p.type === 'number' ? { type: 'number', minimum: p.min_value, maximum: p.max_value, description: `${p.label} (${p.unit ?? 'mm'})` }
      : p.type === 'boolean' ? { type: 'boolean', description: p.label }
      : p.type === 'enum' ? { type: 'string', enum: p.options!.map((o) => o.value), description: `${p.label}: ${p.options!.map((o) => `${o.value} = ${o.label}`).join('; ')}` }
      : { type: 'string', pattern: '^#[0-9a-fA-F]{6}$', description: p.label };
  }
  return [
    { name: 'set_design', description: 'Set every setting of the design type for this product. Called again to correct them after seeing the render. Give width_mm, depth_mm and height_mm only when told the item states no size.',
      input_schema: { type: 'object', properties: { ...props,
        width_mm: { type: 'number', minimum: 50, maximum: 4000, description: 'Its width, mm: only when it states no size' },
        depth_mm: { type: 'number', minimum: 10, maximum: 2000, description: 'Its depth, mm: only when it states no size' },
        height_mm: { type: 'number', minimum: 20, maximum: 3000, description: 'Its height, mm: only when it states no size' },
        seen: { type: 'string', description: 'What you read off the photos (or, with none, what you know of this exact model) that these settings follow, in a few lines; with a size you gave, where it comes from' } }, required: [...gen.params.map((p) => p.key), 'seen'] } as never },
    { name: 'done', description: 'The render matches the product as far as this design type can show it. Say what matches and what the design type cannot show.',
      input_schema: { type: 'object', properties: { matches: { type: 'string' }, cannot_show: { type: 'string' } }, required: ['matches', 'cannot_show'] } as never },
  ];
}

export interface DrawOptions {
  port: ModelPort; model: string; rounds?: number;
  /** where this item's photos and renders are written */
  dir: string;
  /** the spend ledger, and what this run may spend in all (the run's own spend so far is passed in and out) */
  ledger: string; cap: number; spentSoFar: () => number; addSpend: (usd: number) => void;
}

/** one item drawn to its photos on a design type: Claude's settings, its renders, what matches and what can't be shown */
export async function drawToPhotos(it: PhotoItem, design: string, o: DrawOptions): Promise<PhotoResult> {
  const gen = getGenerator(design);
  if (!gen || !DESIGNS[design]) throw new Error(`no design type ${design} on the Claude route`);
  const rounds = o.rounds ?? ROUNDS, TOOLS = toolsFor(design);
  const SYSTEM = `You set the settings of a 3D design type so a product in HomeLane's catalogue looks like the real product in SpaceCraft, HomeLane's room designer. You never draw: V2's code draws it from your settings, at the size the listing states.
The design type (${design}) draws ${DESIGNS[design].what}.
Rules: ${DESIGNS[design].rules} Colours are hex read off the product itself, not what a photo shows on a screen or inside it. Where the photos don't show something, use what you know of that exact model and say so.`;
  const current = it.generator === design ? it.params : null;
  const ev = it.evidence.filter((e) => /mm$|size|width|depth|height|stand/i.test(`${e.field_path ?? ''} ${e.quote}`)).slice(0, 6);
  const intro = [
    `Product: ${it.name} (code ${it.code}).`,
    it.size ? `Stated size: ${it.size.width_mm} W x ${it.size.depth_mm} D x ${it.size.height_mm} H mm.` : 'It states no size: give width_mm, depth_mm and height_mm from its photos and what you know of this model, and say where they come from.',
    ...(ev.length ? ['What the listing says of its size:', ...ev.map((e) => `- "${e.quote}"${e.locator ? ` (${e.locator})` : ''}`)] : []),
    it.photos.length ? `Its ${it.photos.length} photos from the HomeLane Store follow.` : 'V2 has no photo of this product: set it from what you know of this exact model (its name and model number), and say in "seen" that you did.',
    current
      ? `It is on this design type already. Its current settings: ${JSON.stringify(current)}. Its current render follows the photos. Keep what is right; correct what differs; and use the detail settings (rounded edges, borders, ribs, racks, lit digits, rings, labels, rims, finishes, and the like) wherever the photos show that detail. Aim for it to read as this exact product at a glance.`
      : 'It moves to this design type from another that drew it as a plain shape or a stand-in. Read every setting off the photos, using the detail settings wherever the photos show that detail. Aim for it to read as this exact product at a glance.',
    'Call set_design with every setting.',
  ].join('\n');
  const now = current ? ['3q', 'front'].map((v) => renderPng(drawOn(design, it, current), colourOf, v, RW, RH)) : [];
  const messages: CreateParams['messages'] = [{ role: 'user', content: [{ type: 'text', text: intro }, ...it.photos.slice(0, 6).map((p) => img(p, 'image/jpeg')),
    ...(now.length ? [{ type: 'text' as const, text: 'Its current render (three-quarter, front):' }, ...now.map((v) => img(v, 'image/png'))] : [])] }];
  it.photos.slice(0, 6).forEach((p, i) => fs.writeFileSync(path.join(o.dir, `${it.code}-photo-${i}.jpg`), p));
  const done: PhotoResult['rounds'] = [];
  let itemCost = 0, fin: PhotoResult['done'] = null;
  for (let round = 1; round <= rounds + 1 && !fin; round++) {
    if (o.spentSoFar() >= o.cap) throw new Error(`the run has spent $${o.spentSoFar().toFixed(2)} of its $${o.cap} cap`);
    const res = await o.port.create({ model: o.model, max_tokens: 4000, system: SYSTEM, tools: TOOLS, messages } as CreateParams);
    const u = usageOf(o.model, res.usage);
    o.addSpend(u.cost); itemCost += u.cost;
    fs.appendFileSync(o.ledger, JSON.stringify({ at: new Date().toISOString(), what: design, code: it.code, round, model: o.model, in: u.in, out: u.out, cost: r4(u.cost) }) + '\n');
    // more than one call in a reply: the setting one is taken, each other is answered as passed over
    const uses = res.content.filter((c) => c.type === 'tool_use') as { id: string; name: string; input: Record<string, unknown> }[];
    const use = uses.find((x) => x.name === 'set_design') ?? uses[0];
    const others = uses.filter((x) => x !== use).map((x) => ({ type: 'tool_result' as const, tool_use_id: x.id, content: 'Passed over: one call at a time.' }));
    messages.push({ role: 'assistant', content: res.content as never });
    // an answer in words only is asked again for its tool
    if (!use) { messages.push({ role: 'user', content: 'Answer with a tool: set_design with every setting, or done.' }); round--; if (o.spentSoFar() >= o.cap) break; continue; }
    if (use.name === 'done') { fin = use.input as unknown as NonNullable<PhotoResult['done']>; break; }
    // its settings held to the design type's own ranges; a size only for an item that states none
    const params: Record<string, ParamValue> = {};
    if (!it.size) for (const k of ['width_mm', 'depth_mm', 'height_mm']) { const v = Number(use.input[k]); if (Number.isFinite(v) && v > 0) params[k] = Math.round(v); }
    for (const p of gen.params) {
      let v = use.input[p.key] as ParamValue | undefined;
      if (v == null) continue;
      if (p.type === 'number') v = Math.min(p.max_value ?? Infinity, Math.max(p.min_value ?? -Infinity, Number(v)));
      if (p.type === 'enum' && !p.options!.some((x) => x.value === v)) continue;
      if (p.type === 'text' && !/^#[0-9a-f]{6}$/i.test(String(v))) continue;
      params[p.key] = v;
    }
    done.push({ params, seen: String(use.input.seen ?? ''), cost: r4(u.cost) });
    const ir = drawOn(design, it, params);
    const views = ['front', '3q', 'side'].map((v) => renderPng(ir, colourOf, v, RW, RH));
    views.forEach((png, i) => fs.writeFileSync(path.join(o.dir, `${it.code}-r${round}-${['front', '3q', 'side'][i]}.png`), png));
    if (round > rounds) break;
    messages.push({ role: 'user', content: [
      ...others,
      { type: 'tool_result', tool_use_id: use.id, content: `Drawn: ${Math.round(ir.bounds.w)} x ${Math.round(ir.bounds.d)} x ${Math.round(ir.bounds.h)} mm overall (W x D x H, everything that stands proud included). Renders follow: front, three-quarter from the left, side.` },
      ...views.map((v) => img(v, 'image/png')),
      { type: 'text', text: 'Compare the renders with the product (its photos, or what you know of it). If something differs that a setting can change, call set_design with every setting corrected; if it matches as far as this design type can show, call done.' },
    ] });
  }
  if (!done.length) throw new Error('Claude set nothing');
  const last = done[done.length - 1];
  const { width_mm, depth_mm, height_mm, ...params } = last.params;
  const assumed = it.size ? null : { width_mm: Number(width_mm), depth_mm: Number(depth_mm), height_mm: Number(height_mm) };
  return { code: it.code, sku_id: it.sku_id, name: it.name, design, photos: it.photos.length, size: it.size, assumed_size: assumed, params, seen: last.seen, done: fin, rounds: done, cost: r4(itemCost) };
}

/** a run's results as one change set's edits: each item on its design type with Claude's settings, and where they came from */
export function editsOf(results: PhotoResult[], model: string) {
  return Object.fromEntries(results.filter((r) => !r.error).map((r) => [r.sku_id, { design: { generator: r.design, params: r.params,
    ...(r.assumed_size ? { dims: r.assumed_size } : {}),
    source: `drawn to the product by Claude (${model}) from ${r.photos ? `its ${r.photos} store photos` : 'what it knows of this exact model (V2 has no photo of it)'}, rendered and compared over ${r.rounds.length} round(s)${r.assumed_size ? '; its size assumed by Claude, the listing states none' : ''}: ${r.seen.replace(/\s+/g, ' ').slice(0, 400)}` } }]));
}

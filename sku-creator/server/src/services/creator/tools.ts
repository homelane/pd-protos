// The tools Claude uses to build drafts. Every change goes through the same
// save path as the editor (saveDraft), so derived values, evidence and the
// database's publish checks apply identically. The rules engine calls the
// same tools, so a change made without AI is recorded exactly like one made
// with it.

import type Anthropic from '@anthropic-ai/sdk';
import {
  applyValue, BASE_KINDS, BED_RECIPE_KEY, describeRecipe, HEAD_OUTLINES, HEAD_PATTERNS, LEG_KINDS, SOURCE_CHECK, buildGeometry, COMPOSED_KEY, COMPOSED_LOOKS, fieldLabel, getGenerator, JAALI_MOTIFS, needsCheck, OUTLINE_STYLES, partLabel, PLACE_LABEL, PRESET_KEY,
  resolveParams, rangesText, SKU_KINDS, toDraft, upsertEv,
  type BedRecipe, type ComposedSpec, type Draft, type Wish, type PresetPlace, type EvidenceOrigin, type InterfaceType, type ParamValue, type SkuKind,
} from '@sku/core';
import { z } from 'zod';
import { db, one, rows } from '../../db.js';
import { isScanned, pdfIndex, pdfSubset } from '../pdf.js';
import { createSkuFromModule, searchModules } from '../nucleus/index.js';
import { createPreset, liveComponent, partReferences, searchLive } from '../presets.js';
import { colorResolver, createSku, getBundle, HttpError, runWorkflow, saveDraft, settleNewDraft, shadeColors } from '../repo.js';
import { renderModel, type ViewName } from '../render.js';
import { readStored, storeBuffer } from '../storage.js';
import { notStated, numberStated, phraseStated, type PdfText } from '../rules/verify.js';
import { pictureRgba, sampleColour } from './colour.js';
import { closedField, liveCover, liveUnitsByCode, liveUnitsOf, moduleClosure, openAdvice, reuseOf, unitClosure, unitsByVersion, wishText, type LiveUnit, type Reuse } from './reuse.js';
import { get, isPublic, MAX_IMAGE, tag } from './linkPage.js';
import { readLink } from './links.js';
import { addChatSku, attachFilesTo, attachments, chatSkus, getSession, referenceFor } from './session.js';

export interface ToolContext { sessionId: string; actor: string; runId: number | null; /** 'rules' when no model made the call */ by?: 'claude' | 'rules' }
export interface ToolOutcome {
  ok: boolean; summary: string; result: unknown;
  /** rich tool_result content (page placeholders) instead of the JSON result */
  content?: unknown[];
  /** a picture to show in the chat beside the action (a look at the model, a page's photo), under /files */
  image?: string;
  /** a live unit that already covers the ask: the chat shows it as a card that opens the unit */
  reuse?: Reuse;
}

const SOURCE = { type: 'string', description: 'Where the value came from: a file label such as "R1", or "user" when the person told you in this chat.' };
const SKU_CODE = { type: 'string', description: 'Which of this chat\'s SKUs to change, by code. Leave it out to change the current one (the last created or last targeted).' };
const VALUE_ITEM = {
  type: 'object',
  properties: {
    field_path: { type: 'string', description: 'One of the field paths in your instructions' },
    value: { type: 'string', description: 'Numbers as plain digits in mm or INR, e.g. "595" or "54990"' },
    source: SOURCE,
    locator: { type: 'string', description: 'Page, table or image region; "" for user' },
    quote: { type: 'string', description: 'Short verbatim text the value came from' },
    confidence: { type: 'string', enum: ['high', 'medium', 'low'] },
    estimated: { type: 'boolean', description: 'true for a size (width_mm, depth_mm, height_mm) you estimate from a photo because no link, PDF or person states it. Put what you measured it against in quote ("the door beside it, about 2100 high"). The Category checker confirms it before the SKU goes live. Never for prices or for anything a source states.' },
  },
  required: ['field_path', 'value', 'source', 'locator', 'quote', 'confidence'],
};
const PARAM_ITEM = {
  type: 'object',
  properties: {
    key: { type: 'string' },
    value: { type: 'string', description: 'Number, option value, or "true"/"false"' },
    source: SOURCE,
    reason: { type: 'string', description: 'What in the source shows this, in a few words' },
  },
  required: ['key', 'value', 'source', 'reason'],
};
const FINISH_ITEM = {
  type: 'object',
  properties: { slot_key: { type: 'string' }, shade_code: { type: 'string' }, source: SOURCE },
  required: ['slot_key', 'shade_code', 'source'],
};

const PART_ITEM = {
  type: 'object',
  properties: {
    sku: { type: 'string', description: 'Code of a live SKU, from find_live_skus' },
    place: { type: 'string', enum: ['start', 'right', 'left', 'above', 'wall', 'inside', 'on'], description: 'start for the first part; right/left: beside part `of`; above: on top of it (a loft on a wardrobe); wall: on the wall over it, at the part\'s own height unless y is given; inside: an appliance in the opening of part `of`; on: mounted on the face of part `of` (a TV on its wall panel, a mirror on cladding), centred on it unless y or dx move it' },
    of: { type: 'integer', description: 'Position (from 0) of the earlier part it is placed against' },
    to: { type: 'integer', description: 'For above or wall over a run of parts: the last part of the run (centred over of ... to)' },
    gap: { type: 'number', description: 'mm between it and part `of` (beside or on top); 0 by default' },
    dx: { type: 'number', description: 'mm to move it right (negative: left) from where it lands' },
    y: { type: 'number', description: 'Height of its underside above the floor, mm, when the person states one' },
    size: { type: 'object', description: 'The size it is made at in this preset, mm, inside its made_to_measure ranges (a library unit is one code for its family): only the sizes that differ from its own', properties: { width_mm: { type: 'number' }, height_mm: { type: 'number' }, depth_mm: { type: 'number' } } },
  },
  required: ['sku', 'place'],
};

const MM = { type: 'number' };
const SHAPE_PART = {
  type: 'object',
  properties: {
    name: { type: 'string', description: 'What the part is: "back panel", "left bell", "arch frame"' },
    shape: { type: 'string', enum: ['box', 'cylinder', 'sphere', 'board'], description: 'board: a flat piece cut to an outline, with an opening or a jaali' },
    x: { ...MM, description: 'mm from the left of the item to the part' }, y: { ...MM, description: 'mm up from the item\'s underside' }, z: { ...MM, description: 'mm from the back (the wall)' },
    w: MM, h: MM, d: { ...MM, description: 'the part\'s box, mm (a board\'s thickness is its w, h or d across its facing)' },
    facing: { type: 'string', enum: ['front', 'up', 'side'], description: 'board: which face shows the outline (front by default; up for a shelf or ceiling layer; side for a side panel)' },
    outline: { type: 'string', enum: OUTLINE_STYLES, description: 'board: its outline (rect by default); arch styles put the arch on top' },
    rise: { ...MM, description: 'arch outlines: how far the arch rises' },
    lobes: { type: 'integer', description: 'scalloped arches: lobes' },
    opening: {
      type: 'object', description: 'board: a cut-out through it, e.g. the arched opening of a mandir frame',
      properties: { style: { type: 'string', enum: OUTLINE_STYLES }, border: { ...MM, description: 'mm in from the sides and top' }, bottom: { ...MM, description: 'mm up from the bottom' }, rise: MM, lobes: { type: 'integer' } },
      required: ['style', 'border'],
    },
    pattern: {
      type: 'object', description: 'board: a jaali cut through it',
      properties: { motif: { type: 'string', enum: JAALI_MOTIFS }, cell: { ...MM, description: 'spacing of the motif, mm (40 to 150)' }, border: { ...MM, description: 'solid margin, mm' } },
      required: ['motif', 'cell'],
    },
    axis: { type: 'string', enum: ['x', 'y', 'z'], description: 'cylinder: the way it runs (y standing, x across, z front to back)' },
    taper: { type: 'number', description: 'cylinder: top diameter as a share of the bottom (a tapered leg 0.6, a bell 2)' },
    radius: { ...MM, description: 'box: soft corners' },
    look: { type: 'string', enum: COMPOSED_LOOKS, description: 'body and accent take the finish slots; metal, glass, light (glows), fabric, stone are materials' },
    pose: { type: 'string', enum: ['closed', 'open'], description: 'a part that moves, shown in one pose only: open for what appears when a recliner\'s footrest is out or a sofa bed is unfolded (it may reach past the design box), closed for what is there only when shut (the folded footrest\'s front panel). Leave out for a part that is always there.' },
    tilt: { type: 'number', description: 'degrees, -80 to 80, about the part\'s left-right axis: positive lifts its front end (an angled headrest, a footrest raised)' },
    color: { type: 'string', description: 'the colour in the photo, #rrggbb (leave out to use the finish slot)' },
  },
  required: ['name', 'shape', 'x', 'y', 'z', 'w', 'h', 'd'],
};

const HEX = { type: 'string', description: '#rrggbb' };
const PATTERN = { type: 'string', enum: [...HEAD_PATTERNS] };
const FABRIC_KINDS = ['velvet', 'linen', 'boucle', 'leather', 'chenille', 'wood'] as const;
const RECIPE = {
  type: 'object',
  properties: {
    material: { type: 'string', enum: ['upholstered', 'wood'], description: 'upholstered: headboard and base covered in the fabric; wood: laminate, veneer or solid wood' },
    fabric_kind: { type: 'string', enum: FABRIC_KINDS.slice(0, 5), description: 'how the fabric reads: velvet has a sheen, linen and boucle are matte, leather shines a little' },
    size: { type: 'object', properties: { w: MM, d: MM }, required: ['w', 'd'], description: 'overall width and length you read the design at, headboard and wings included; the SKU\'s stated size wins' },
    bed_height: { ...MM, description: 'top of the base or rails (where the mattress lies) off the floor, typically 300 to 400' },
    headboard: {
      type: 'object',
      properties: {
        height: { ...MM, description: 'floor to the headboard\'s top (the SKU\'s stated height wins)' },
        thickness: { ...MM, description: 'wall to its face: about 80 to 150 padded, 40 to 60 wood' },
        outline: { type: 'string', enum: [...HEAD_OUTLINES], description: 'rect: straight top; rounded: soft top corners (corner_radius); arch: a curved top (arch_rise); wingback: posts either side (wings); framed: a panel inside an outer frame (frame); wrap: it wraps round the bed\'s sides; profile: any other top (a wave, a cloud, higher on one side), drawn through top_profile' },
        corner_radius: MM, arch_rise: MM,
        top_profile: { type: 'array', items: { type: 'number' }, description: 'profile: the top edge\'s height at evenly spaced points from the left edge to the right, as shares of its highest (1), 5 to 13 points read off the front photo; a smooth curve is drawn through them. A cloud top: [0.84, 0.96, 1, 0.93, 0.86, 0.9, 0.94, 0.9, 0.82]' },
        pattern: { type: 'string', enum: [...HEAD_PATTERNS], description: 'its face: vertical_channels or horizontal_channels (stitched channels), scalloped_channels (channels with rounded tops, a scalloped skyline), shell (pleats fanning from the bottom centre), blocks (padded rectangles in rows), square_tufted or diamond_tufted (buttoned), sunburst (rays from a point), buttons_row, vertical_slats or horizontal_slats (wood), carved_diamonds, herringbone, shelves (open shelves in it), cane (a cane panel), plain' },
        pattern_size: { ...MM, description: 'one channel\'s width, one block\'s or tuft\'s size, one slat\'s width: count them across the photo and divide its width' },
        pattern_rows: { type: 'integer', description: 'rows of horizontal channels, blocks or shelves' },
        band: { ...MM, description: 'a plain band along its bottom, up to this height off the floor, the pattern above it' },
        wings: { type: 'object', properties: { width: MM, depth: MM }, required: ['width'] },
        frame: { type: 'object', properties: { width: MM, color: HEX }, required: ['width'] },
        trim: { type: 'object', properties: { kind: { type: 'string', enum: ['metal', 'wood', 'piping'] }, color: HEX }, required: ['kind'] },
        buttons: { type: 'integer', description: 'buttons_row: how many across' },
      },
      required: ['outline', 'pattern'],
    },
    base: {
      type: 'object',
      properties: {
        kind: { type: 'string', enum: [...BASE_KINDS], description: 'storage_box: a box to the floor, on a plinth or on legs; drawers: drawers in its sides; rails_on_legs: rails standing on legs, open below; platform: a low deck wider than the mattress' },
        storage: { type: 'string', enum: ['hydraulic', 'box', 'drawers', 'none'] },
        rail: { ...MM, description: 'rails_on_legs: the rails\' depth, top to bottom' }, rail_thickness: MM,
        corner_radius: { ...MM, description: 'upholstered: rounds every edge of the base, in plan and over its top and bottom: 20 to 40 for a crisp box, about half its height for a soft, bolster-like base' },
        foot_pattern: { ...PATTERN, description: 'a pattern on the foot of the base, when the photo shows one' },
      },
      required: ['kind'],
    },
    footboard: { type: 'object', properties: { height: { ...MM, description: 'its top off the floor' }, pattern: PATTERN }, required: ['height'] },
    legs: { type: 'object', properties: { kind: { type: 'string', enum: [...LEG_KINDS], description: 'none: the base sits on the floor; plinth: a dark recess under it, so it floats; block_feet: low square blocks; bun_feet: round wooden buns; round_metal or square_metal: metal legs; tapered_wood: slim tapered wooden legs; turned_wood: turned wooden legs' }, height: { ...MM, description: 'from the floor to the base' }, color: HEX }, required: ['kind'] },
    wood: { ...HEX, description: 'the wood of a wooden bed, of wood trim and of wooden legs' },
    finishes: {
      type: 'array',
      description: 'every fabric or finish it is sold in, the one in the main photo first: id f1, f2 ...; the name as the page gives it; hex from the page\'s swatch colour (sample_colour on the swatch or photo when the page gives none)',
      items: { type: 'object', properties: { id: { type: 'string' }, name: { type: 'string' }, hex: HEX, kind: { type: 'string', enum: [...FABRIC_KINDS] } }, required: ['id', 'name', 'hex'] },
    },
  },
  required: ['material', 'headboard', 'base', 'finishes'],
};
const VIEW_NAMES: ViewName[] = ['front', 'three_quarter', 'side', 'top', 'back_three_quarter'];

/** Pages per view_pages call. Each page costs about as much as a photo. */
export const MAX_PAGES_PER_VIEW = 6;

export const TOOLS: Anthropic.Beta.BetaTool[] = [
  {
    name: 'find_modules',
    description: 'Search the HomeLane module library (the design platform\'s own module definitions: kitchen base/wall/tall, Gola and G-profile, float and semi-modular, wardrobes, lofts, storage, vanity). Returns the best matches with their id, code, front layout and allowed width, height and depth. Use it for any modular furniture before creating a SKU. Each match says which live SKUs are already made from it and the sizes they are made to measure (live_units): a size inside that range is the live unit, so do not create it again. It also says whether the module is closed (a side panel each end, a top, fronts) or what is open.',
    eager_input_streaming: true,
    input_schema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Words from the description, e.g. "base 2 drawer", "gola wall lift up", "tall oven microwave", or a module code such as B2DR' },
        brand: { type: 'string', enum: ['HOMELANE', 'LUXE', 'DC', 'DOOWUP', 'DEALER'], description: 'Brand range; HOMELANE unless the person says otherwise' },
      },
      required: ['query'],
    },
  },
  {
    name: 'create_from_module',
    description: 'Create a SKU from a library module (an id from find_modules). Its carcass, fronts, size ranges, cut list and drilling come from the module; pass the sizes and anything else the person or files state as parameters and values, as for create_sku. Sizes outside the module\'s range are refused with the range. If a live SKU of this module already covers the sizes asked, nothing is created: the result names the live unit to use instead, and you tell the person to use it.',
    eager_input_streaming: true,
    input_schema: {
      type: 'object',
      properties: {
        module_id: { type: 'integer' },
        name: { type: 'string', description: 'Catalogue name; leave "" to use the module name and width' },
        code: { type: 'string', description: 'SKU code if the person gave one, else ""' },
        files: { type: 'array', items: { type: 'string' }, description: 'Chat file labels that are sources for this SKU; empty means all chat files' },
        parameters: { type: 'array', items: PARAM_ITEM, description: 'e.g. width_mm, height_mm, depth_mm, handle, hinge_side' },
        values: { type: 'array', items: VALUE_ITEM },
        finishes: { type: 'array', items: FINISH_ITEM },
        own_top: { type: 'boolean', description: 'true to make a kitchen base unit for another room (a sideboard, a TV console, a bar unit): it closes with its own counter top in the shutter finish instead of waiting for the kitchen counter. Only for kitchen base modules.' },
        category_code: { type: 'string', description: 'file it in this category instead of the module\'s, e.g. a living-room one; "" keeps the module\'s' },
        allow_duplicate: { type: 'boolean', description: 'true only when the person has said they want a separate SKU even though a live one covers it (their own code, a different spec). Never on your own.' },
      },
      required: ['module_id', 'name', 'code'],
    },
  },
  {
    name: 'create_sku',
    description: 'Create a new draft SKU in this chat and make it the current one, with everything the sources state about it in the same call: values, parameters and finishes. A chat can hold several SKUs; create them one after another. The chat files you list (all of them if you pass none) become its references. Returns the draft with its parameters, finish slots and checklist.',
    eager_input_streaming: true,
    input_schema: {
      type: 'object',
      properties: {
        kind: { type: 'string', enum: [...SKU_KINDS], description: 'parametric, hosted, fixed, surface or site' },
        origin: { type: 'string', enum: ['catalogue', 'concept'], description: 'concept for an item made from an outside photo (not a HomeLane product); catalogue otherwise' },
        category_code: { type: 'string', description: 'A category code from the list in your instructions' },
        generator_key: { type: 'string', description: 'A generator key for this kind, or "" for none (fixed items can rely on an uploaded model)' },
        name: { type: 'string', description: 'A clear catalogue name, e.g. "Built-in oven 60 cm, black glass"' },
        brand: { type: 'string', description: 'Brand as stated, or ""' },
        code: { type: 'string', description: 'SKU code if the person gave one, else "" to generate it' },
        files: { type: 'array', items: { type: 'string' }, description: 'Chat file labels that are sources for this SKU, e.g. ["R1"]. Empty means all chat files.' },
        values: { type: 'array', items: VALUE_ITEM, description: 'Stated values, as for set_values' },
        parameters: { type: 'array', items: PARAM_ITEM, description: 'Parameter values, as for set_parameters. Use the parameter keys of the generator you chose.' },
        finishes: { type: 'array', items: FINISH_ITEM, description: 'Finish choices, as for set_finish' },
      },
      required: ['kind', 'category_code', 'generator_key', 'name', 'brand', 'code'],
    },
  },
  {
    name: 'set_shape',
    description: 'Lay out a concept\'s parts so it looks like its photo (generator concept.composed@1; the SKU switches to it). Give the size you lay the parts out at and every part at once: it replaces the parts before. The item is built to its stated W x H x D and the parts scale to it, boards keeping their thickness. The photo sets only the look: never record a size from it. Returns the parts as built and the checklist.',
    eager_input_streaming: true,
    input_schema: {
      type: 'object',
      properties: {
        sku_code: SKU_CODE,
        design: { type: 'object', properties: { w: MM, h: MM, d: MM }, required: ['w', 'h', 'd'], description: 'The size you lay the parts out at, mm: the stated size when there is one' },
        parts: { type: 'array', items: SHAPE_PART, description: 'Every part, at most 60' },
      },
      required: ['design', 'parts'],
    },
  },
  {
    name: 'set_recipe',
    description: 'Model a bed of any design as a recipe (generator furniture.bedRecipe@1; the SKU switches to it): the headboard\'s outline and face, wings, frame and trim, the base, footboard and legs, the material, and every fabric or finish it is sold in with its colour. Send the whole recipe each time: it replaces the one before. Built to the SKU\'s stated size when there is one, else the recipe\'s. Then look_at_model and compare it with the photos.',
    eager_input_streaming: true,
    input_schema: { type: 'object', properties: { sku_code: SKU_CODE, recipe: RECIPE }, required: ['recipe'] },
  },
  {
    name: 'set_values',
    description: 'Record stated values on a draft: size, price, installation cutout, name, brand and spec facts. Each value must cite its source. Returns what was applied, anything rejected and why, and the checklist.',
    eager_input_streaming: true,
    input_schema: { type: 'object', properties: { sku_code: SKU_CODE, values: { type: 'array', items: VALUE_ITEM } }, required: ['values'] },
  },
  {
    name: 'set_parameters',
    description: 'Set default values for the generator parameters (seats, arm_style, appliance, drawer_count, width_mm on a module). Use it for features visible in a photo or drawing, or stated by the person. Values outside a parameter\'s range are rejected with the range.',
    eager_input_streaming: true,
    input_schema: { type: 'object', properties: { sku_code: SKU_CODE, values: { type: 'array', items: PARAM_ITEM } }, required: ['values'] },
  },
  {
    name: 'set_finish',
    description: 'Set the default shade of one finish slot (shutter, carcass, upholstery, legs ...). Use a shade code from your instructions. The shade is added to the slot\'s allowed options if needed.',
    eager_input_streaming: true,
    input_schema: { type: 'object', properties: { sku_code: SKU_CODE, ...FINISH_ITEM.properties }, required: FINISH_ITEM.required },
  },
  {
    name: 'make_variants',
    description: 'Copy a module SKU into other widths, e.g. 450, 600 and 900 wide versions of the same base unit. Each copy keeps the parameters, finishes, references and cited values, gets the new width, and is a new SKU in this chat. Much cheaper than creating each one.',
    eager_input_streaming: true,
    input_schema: {
      type: 'object',
      properties: { sku_code: SKU_CODE, widths: { type: 'array', items: { type: 'integer' }, description: 'Widths in mm, one new SKU each' } },
      required: ['widths'],
    },
  },
  {
    name: 'make_size_variants',
    description: 'Copy a bought-in SKU (a bed, a sofa) into its other sizes: each a new SKU in this chat with the same model, fabrics, references and cited values, and its own size and price, each cited to the page or file that states it (checked against its text, as set_values is). A size with neither a size nor a price accepted is not made.',
    eager_input_streaming: true,
    input_schema: {
      type: 'object',
      properties: {
        sku_code: SKU_CODE,
        sizes: {
          type: 'array', description: 'One new SKU each',
          items: {
            type: 'object',
            properties: {
              label: { type: 'string', description: 'The size as the page names it: "King", "Queen", "3 seater"' },
              name: { type: 'string', description: 'Catalogue name; leave "" to use the SKU\'s name with this size' },
              values: { type: 'array', items: VALUE_ITEM, description: 'width_mm, depth_mm, height_mm and pricing.mrp for this size, cited' },
            },
            required: ['label', 'values'],
          },
        },
      },
      required: ['sizes'],
    },
  },
  {
    name: 'view_pages',
    description: `Look at pages of a PDF from this chat. Long PDFs arrive as their text layer only; drawings, dimension lines and tables are visible only through this tool. Ask for the pages that cover the item you are working on (at most ${MAX_PAGES_PER_VIEW} per call). Pages you have viewed stay visible for the rest of the chat.`,
    eager_input_streaming: true,
    input_schema: {
      type: 'object',
      properties: { file: { type: 'string', description: 'File label, e.g. "R1"' }, pages: { type: 'array', items: { type: 'integer' }, description: 'Page numbers, starting at 1' } },
      required: ['file', 'pages'],
    },
  },
  {
    name: 'read_page',
    description: 'Read a web page into this chat, as a link pasted in a message is: its text, the product data the shop puts in it (every option such as size and colour, each colour\'s swatch colour, each variant\'s price, a photo of each colour) and up to six photos, which you see. A page that lists products gives their links. It also reads a photo or a PDF by its address (a colour\'s photo from the product data, say). What it reads becomes chat files you cite like any other; a value cited to a page is checked against its text. A link already read is not read again.',
    eager_input_streaming: true,
    input_schema: {
      type: 'object',
      properties: { url: { type: 'string' }, photos: { type: 'integer', description: 'How many of its photos to see, 0 to 6 (6 by default)' } },
      required: ['url'],
    },
  },
  {
    name: 'look_at_model',
    description: 'See a draft\'s 3D model as built, beside one of its product photos in the same picture: the photo on the left, then the model from the front and three-quarters (or the views you name), in one of its fabrics or finishes. Name every difference between them (the outline and its curve, the pattern\'s count and size, the headboard\'s height against the bed, the base\'s height and shape, the legs, the colour), fix them and look again until none is worth fixing.',
    eager_input_streaming: true,
    input_schema: {
      type: 'object',
      properties: {
        sku_code: SKU_CODE,
        views: { type: 'array', items: { type: 'string', enum: VIEW_NAMES }, description: 'At most 3; front and three_quarter by default (with side when there is no photo); pick the one the photo is taken from' },
        finish: { type: 'string', description: 'A fabric or finish of the SKU, by id or name (its default otherwise)' },
        compare_with: { type: 'string', description: 'The photo to set beside it, by label (the front or three-quarter photo of the colour you show); the SKU\'s first photo by default; "none" for the model alone' },
        pose: { type: 'string', enum: ['closed', 'open'], description: 'For an item with parts that move: which pose to show (closed by default). Compare the open pose with a photo that shows it open, the closed pose with one that shows it shut.' },
      },
      required: [],
    },
  },
  {
    name: 'sample_colour',
    description: 'Read the colour of a region of a photo or swatch as #rrggbb (its average). For a fabric or finish whose swatch has no colour code on the page: sample its swatch picture, or a flat, evenly lit area of it in a photo (shade reads darker). The shop\'s own swatch colour, when the page gives one, wins.',
    eager_input_streaming: true,
    input_schema: {
      type: 'object',
      properties: {
        file: { type: 'string', description: 'A chat photo by label, e.g. "R3"' },
        url: { type: 'string', description: 'Or a picture\'s address (a swatch image from the product data)' },
        region: { type: 'object', description: 'The area to average, as shares of the picture from its top-left (0 to 1); the whole picture when left out', properties: { x: { type: 'number' }, y: { type: 'number' }, w: { type: 'number' }, h: { type: 'number' } }, required: ['x', 'y', 'w', 'h'] },
      },
      required: [],
    },
  },
  {
    name: 'set_generator',
    description: 'Switch the geometry generator, when the item turns out to be something else (for example a table rather than a box). Resets parameters to the new generator\'s defaults.',
    eager_input_streaming: true,
    input_schema: { type: 'object', properties: { sku_code: SKU_CODE, generator_key: { type: 'string' } }, required: ['generator_key'] },
  },
  {
    name: 'find_live_skus',
    description: 'Search the live catalogue (approved SKUs only) for parts of a preset: modules, wall panels, appliances. Words can be what it is or where it goes ("tv unit", "wall panel", "wardrobe 2 shutter", "dresser", "study", "built-in oven", "tall oven"). Returns code, name, what the design canvas uses it for, size and price.',
    eager_input_streaming: true,
    input_schema: { type: 'object', properties: { query: { type: 'string' }, include_in_progress: { type: 'boolean', description: 'true to also find SKUs still being made (drafts, in Category check), e.g. parts you just created from the library; they come back with live: false' } }, required: ['query'] },
  },
  {
    name: 'create_preset',
    description: 'Create a preset: live SKUs put together as one unit (a TV unit with its wall panel, a wardrobe with a study table or dresser, a tall unit with its built-in oven). List the parts in order; each part after the first is placed against an earlier one by its position in the list (0 is the first). The server builds it from the parts\' approved versions, prices it as the sum of their prices, cites each part, and checks the fit. Returns the draft with where each part landed and what the checks found.',
    eager_input_streaming: true,
    input_schema: {
      type: 'object',
      properties: {
        name: { type: 'string', description: 'Catalogue name saying what it is, e.g. "TV wall: two TV units with a Linea panel, 1800"' },
        code: { type: 'string', description: 'SKU code if the person gave one, else ""' },
        room: { type: 'string', enum: ['living', 'bedroom', 'kitchen', 'bathroom'] },
        role: { type: 'string', description: 'Optional: what a design canvas uses it for, in camelCase: tvWall, wardrobeStudy, wardrobeDresser, ovenTower ...' },
        parts: { type: 'array', items: PART_ITEM, description: 'The parts, in order' },
      },
      required: ['name', 'code', 'room', 'parts'],
    },
  },
  {
    name: 'set_preset_parts',
    description: 'Replace the parts of a preset draft in this chat (the whole list, in order, placed as for create_preset). Use it to add, drop, swap or move parts.',
    eager_input_streaming: true,
    input_schema: { type: 'object', properties: { sku_code: SKU_CODE, parts: { type: 'array', items: PART_ITEM } }, required: ['parts'] },
  },
  {
    name: 'get_draft',
    description: 'Read a draft in full and its checklist, plus the list of every SKU in this chat.',
    eager_input_streaming: true,
    input_schema: { type: 'object', properties: { sku_code: SKU_CODE }, required: [] },
  },
  {
    name: 'finish',
    description: 'End your turn with this reply to the person, in the same response as your last edit calls, so no extra step is needed. The server adds a status line under it showing where each value came from. If an edit in the same response fails, you get the error and can fix it first.',
    eager_input_streaming: true,
    input_schema: { type: 'object', properties: { reply: { type: 'string', description: 'Two to four short sentences for the person' } }, required: ['reply'] },
  },
];

// ------------------------------------------------------------ validation --

const Src = z.string().trim().regex(/^(user|R\d+)$/i, 'source must be "user" or a file label like R1');
const Value = z.object({
  field_path: z.string().min(1), value: z.union([z.string(), z.number()]).transform(String), source: Src,
  locator: z.string().default(''), quote: z.string().default(''), confidence: z.enum(['high', 'medium', 'low']).default('medium'),
  estimated: z.boolean().default(false),
});
const SIZES = new Set(['width_mm', 'depth_mm', 'height_mm']);
const Param = z.object({ key: z.string().min(1), value: z.union([z.string(), z.number(), z.boolean()]).transform(String), source: Src, reason: z.string().default('') });
const Finish = z.object({ slot_key: z.string().min(1), shade_code: z.string().min(1), source: Src });
const PartIn = z.object({
  sku: z.string().min(1), place: z.enum(['start', 'right', 'left', 'above', 'wall', 'inside', 'on']),
  of: z.coerce.number().int().min(0).optional(), to: z.coerce.number().int().min(0).optional(),
  gap: z.coerce.number().min(0).max(2000).optional(), dx: z.coerce.number().min(-3000).max(3000).optional(), y: z.coerce.number().min(0).max(3000).optional(),
  size: z.object({ width_mm: z.coerce.number().positive().optional(), height_mm: z.coerce.number().positive().optional(), depth_mm: z.coerce.number().positive().optional() }).optional(),
});
/** A part as the preset stores it; a part placed against one that isn't before it is refused */
function placeOf(p: z.infer<typeof PartIn>, i: number): PresetPlace {
  if (p.place === 'start' || i === 0) return { at: 'start' };
  const of = p.of ?? i - 1;
  if (of >= i) throw new ToolError(`Part ${i} (${p.sku}) is placed against part ${of}, which isn't before it.`);
  if (p.place === 'right' || p.place === 'left') return { at: p.place, of, ...(p.gap ? { gap: p.gap } : {}) };
  if (p.place === 'above') return { at: 'above', of, ...(p.to != null ? { to: p.to } : {}), ...(p.gap ? { gap: p.gap } : {}), ...(p.dx ? { dx: p.dx } : {}) };
  if (p.place === 'wall') return { at: 'wall', of, ...(p.to != null ? { to: p.to } : {}), ...(p.dx ? { dx: p.dx } : {}) };
  if (p.place === 'on') return { at: 'on', of, ...(p.dx ? { dx: p.dx } : {}) };
  return { at: 'inside', of, ...(p.dx ? { dx: p.dx } : {}) };
}
const Pos = z.coerce.number().min(-50_000).max(50_000);
const Size = z.coerce.number().positive().max(50_000);
const Outline = z.enum(OUTLINE_STYLES as [string, ...string[]]);
const ShapePart = z.object({
  name: z.string().min(1).max(80), shape: z.enum(['box', 'cylinder', 'sphere', 'board']),
  x: Pos, y: Pos, z: Pos, w: Size, h: Size, d: Size,
  facing: z.enum(['front', 'up', 'side']).optional(), outline: Outline.optional(),
  rise: z.coerce.number().min(0).max(20_000).optional(), lobes: z.coerce.number().int().min(2).max(15).optional(),
  opening: z.object({ style: Outline, border: z.coerce.number().min(0).max(5000), bottom: z.coerce.number().min(0).max(5000).optional(), rise: z.coerce.number().min(0).max(20_000).optional(), lobes: z.coerce.number().int().min(2).max(15).optional() }).optional(),
  pattern: z.object({ motif: z.enum(JAALI_MOTIFS as [string, ...string[]]), cell: z.coerce.number().min(20).max(600), border: z.coerce.number().min(0).max(2000).optional() }).optional(),
  axis: z.enum(['x', 'y', 'z']).optional(), taper: z.coerce.number().min(0.05).max(3).optional(), radius: z.coerce.number().min(0).max(2000).optional(),
  look: z.enum(COMPOSED_LOOKS as [string, ...string[]]).optional(), color: z.string().regex(/^#[0-9a-fA-F]{6}$/, 'colour as #rrggbb').optional(),
  pose: z.enum(['closed', 'open']).optional(), tilt: z.coerce.number().min(-80).max(80).optional(),
});
/** The tool's flat part into the generator's: the outline, opening and jaali go under cut. */
function composedSpec(design: { w: number; h: number; d: number }, parts: z.infer<typeof ShapePart>[]): ComposedSpec {
  return {
    design,
    parts: parts.map(({ outline, rise, lobes, opening, pattern, ...p }) => ({
      ...p,
      ...(p.shape === 'board' && (outline || opening || pattern) ? { cut: {
        ...(outline ? { outline: { style: outline, ...(rise != null ? { rise } : {}), ...(lobes ? { lobes } : {}) } } : {}),
        ...(opening ? { opening } : {}), ...(pattern ? { pattern } : {}),
      } } : {}),
    })) as ComposedSpec['parts'],
  };
}
const Hex = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'colour as #rrggbb');
const Mm = (max: number) => z.coerce.number().min(0).max(max);
const Pattern = z.enum(HEAD_PATTERNS as unknown as [string, ...string[]]);
const Recipe = z.object({
  material: z.enum(['upholstered', 'wood']),
  fabric_kind: z.enum(['velvet', 'linen', 'boucle', 'leather', 'chenille']).optional(),
  size: z.object({ w: z.coerce.number().min(900).max(2600), d: z.coerce.number().min(1700).max(2700) }).optional(),
  bed_height: Mm(800).optional(),
  headboard: z.object({
    height: Mm(2000).optional(), thickness: Mm(400).optional(),
    outline: z.enum(HEAD_OUTLINES as unknown as [string, ...string[]]), corner_radius: Mm(1000).optional(), arch_rise: Mm(1000).optional(),
    top_profile: z.array(z.coerce.number().min(0.2).max(1.5)).min(2).max(17).optional(),
    pattern: Pattern, pattern_size: Mm(1000).optional(), pattern_rows: z.coerce.number().int().min(1).max(12).optional(), band: Mm(1500).optional(),
    wings: z.object({ width: Mm(600), depth: Mm(600).optional() }).optional(),
    frame: z.object({ width: Mm(400), color: Hex.optional() }).optional(),
    trim: z.object({ kind: z.enum(['metal', 'wood', 'piping']), color: Hex.optional() }).optional(),
    buttons: z.coerce.number().int().min(1).max(30).optional(),
  }),
  base: z.object({
    kind: z.enum(BASE_KINDS as unknown as [string, ...string[]]), storage: z.enum(['hydraulic', 'box', 'drawers', 'none']).optional(),
    rail: Mm(500).optional(), rail_thickness: Mm(200).optional(), corner_radius: Mm(500).optional(), foot_pattern: Pattern.optional(),
  }),
  footboard: z.object({ height: Mm(1500), pattern: Pattern.optional() }).optional(),
  legs: z.object({ kind: z.enum(LEG_KINDS as unknown as [string, ...string[]]), height: Mm(500).optional(), color: Hex.optional() }).optional(),
  wood: Hex.optional(),
  finishes: z.array(z.object({ id: z.string().trim().min(1).max(12), name: z.string().trim().min(1).max(80), hex: Hex, kind: z.enum(FABRIC_KINDS).optional() })).min(1).max(40),
});
const Region = z.object({ x: z.coerce.number().min(0).max(1), y: z.coerce.number().min(0).max(1), w: z.coerce.number().gt(0).max(1), h: z.coerce.number().gt(0).max(1) });
const Inputs = {
  create_sku: z.object({
    kind: z.enum(SKU_KINDS as [SkuKind, ...SkuKind[]]), origin: z.enum(['catalogue', 'concept']).optional(), category_code: z.string().min(1), generator_key: z.string(),
    name: z.string().min(2).max(160), brand: z.string().max(80), code: z.string().max(40),
    files: z.array(z.string()).max(50).optional(),
    values: z.array(Value).max(40).optional(), parameters: z.array(Param).max(30).optional(), finishes: z.array(Finish).max(10).optional(),
  }),
  find_modules: z.object({ query: z.string().min(1).max(120), brand: z.string().optional() }),
  create_from_module: z.object({
    module_id: z.coerce.number().int().positive(), name: z.string().max(160).default(''), code: z.string().max(40).default(''),
    files: z.array(z.string()).max(50).optional(),
    values: z.array(Value).max(40).optional(), parameters: z.array(Param).max(30).optional(), finishes: z.array(Finish).max(10).optional(),
    own_top: z.boolean().optional(), category_code: z.string().max(80).optional(), allow_duplicate: z.boolean().optional(),
  }),
  set_values: z.object({ sku_code: z.string().optional(), values: z.array(Value).min(1).max(40) }),
  set_shape: z.object({
    sku_code: z.string().optional(),
    design: z.object({ w: Size, h: Size, d: Size }),
    parts: z.array(ShapePart).min(1).max(60),
  }),
  set_parameters: z.object({ sku_code: z.string().optional(), values: z.array(Param).min(1).max(30) }),
  set_finish: Finish.extend({ sku_code: z.string().optional() }),
  make_variants: z.object({ sku_code: z.string().optional(), widths: z.array(z.coerce.number().int().positive()).min(1).max(12) }),
  view_pages: z.object({ file: z.string().min(1), pages: z.array(z.coerce.number().int().positive()).min(1).max(40) }),
  set_recipe: z.object({ sku_code: z.string().optional(), recipe: Recipe }),
  make_size_variants: z.object({ sku_code: z.string().optional(), sizes: z.array(z.object({ label: z.string().trim().min(1).max(40), name: z.string().max(160).default(''), values: z.array(Value).min(1).max(12) })).min(1).max(6) }),
  read_page: z.object({ url: z.string().trim().min(8).max(2000), photos: z.coerce.number().int().min(0).max(6).optional() }),
  look_at_model: z.object({ sku_code: z.string().optional(), views: z.array(z.enum(VIEW_NAMES as [ViewName, ...ViewName[]])).max(3).optional(), finish: z.string().optional(), compare_with: z.string().optional(), pose: z.enum(['closed', 'open']).optional() }),
  sample_colour: z.object({ file: z.string().optional(), url: z.string().optional(), region: Region.optional() }),
  set_generator: z.object({ sku_code: z.string().optional(), generator_key: z.string().min(1) }),
  get_draft: z.object({ sku_code: z.string().optional() }).passthrough(),
  finish: z.object({ reply: z.string().max(4000) }),
  find_live_skus: z.object({ query: z.string().min(1).max(120), include_in_progress: z.boolean().optional() }),
  create_preset: z.object({
    name: z.string().min(2).max(160), code: z.string().max(40).default(''), room: z.enum(['living', 'bedroom', 'kitchen', 'bathroom']),
    role: z.string().max(40).optional(), parts: z.array(PartIn).min(1).max(12),
  }),
  set_preset_parts: z.object({ sku_code: z.string().optional(), parts: z.array(PartIn).min(1).max(12) }),
};

// --------------------------------------------------------------- helpers --

class ToolError extends Error {}

/** The chat SKU a call targets: by code, or the current one. Targeting one by code makes it current. */
async function targetSkuId(ctx: ToolContext, code?: string): Promise<string> {
  const s = await getSession(ctx.sessionId);
  if (code?.trim()) {
    const list = await chatSkus(ctx.sessionId);
    const hit = list.find((k) => k.code.toUpperCase() === code.trim().toUpperCase());
    if (!hit) throw new ToolError(`${code} is not one of this chat's SKUs. This chat has: ${list.map((k) => k.code).join(', ') || 'none yet'}.`);
    if (s.sku_id !== hit.id) await db.query(`update creator_session set sku_id = $2 where id = $1`, [ctx.sessionId, hit.id]);
    return hit.id;
  }
  if (!s.sku_id) throw new ToolError('No SKU yet. Call create_sku first.');
  return s.sku_id;
}

type Bundle = Awaited<ReturnType<typeof getBundle>>;

async function editable(ctx: ToolContext, code?: string): Promise<Bundle> {
  let bundle = await getBundle(await targetSkuId(ctx, code));
  // sent for Category check by this person (the chat sends what it finishes): taken back to change, sent again when done
  if (bundle.version.state === 'in_review') {
    const sent = [...bundle.events].reverse().find((e) => e.action === 'submitted' && e.version_no === bundle.version.version_no);
    if (sent && sent.actor.trim().toLowerCase() === ctx.actor.trim().toLowerCase()) {
      await runWorkflow('recall', bundle.version.id, ctx.actor, 'Taken back to change it in chat');
      bundle = await getBundle(bundle.sku.id);
    }
  }
  if (bundle.version.state !== 'draft') {
    throw new ToolError(`${bundle.sku.code} v${bundle.version.version_no} is ${bundle.version.state.replace('_', ' ')}, so it can't be changed here. The person can start a new version in the editor.`);
  }
  return bundle;
}

let interfaceTypes: InterfaceType[] | null = null;
async function types() {
  interfaceTypes ??= await rows<InterfaceType>(`select code, name, description, spec_keys from interface_type`);
  return interfaceTypes;
}

// who confirms a value: the person for what they told the chat; the source check for a value read from a page or a
// PDF's text and found stated there (checked as it is read, below); nobody yet for one read from a photo or a drawing,
// which the Category checker sees as not checked (PD, 11 Oct 2026: no confirming what the system already filled in)
function originFor(source: string, ctx: ToolContext, checked = false): EvidenceOrigin {
  return /^user$/i.test(source)
    ? { method: 'manual', confirmed_by: ctx.actor, agent_run_id: ctx.runId }
    : { method: 'ai_extracted', agent_run_id: ctx.runId, ...(checked ? { confirmed_by: SOURCE_CHECK } : {}) };
}

const PREFIX: Record<string, string> = { modular: 'MOD', ceiling: 'FC', appliances: 'APL', furniture: 'LF', surfaces: 'SRF', 'site-work': 'SW' };
const APPLIANCE: [RegExp, string][] = [
  [/oven/, 'oven'], [/microwave/, 'microwave'], [/refrigerator/, 'refrigerator'], [/hob/, 'hob'],
  [/chimney/, 'chimney'], [/dishwasher/, 'dishwasher'], [/washing/, 'washing_machine'],
];

async function uniqueCode(categoryCode: string, name: string, wanted: string): Promise<string> {
  const clean = wanted.toUpperCase().replace(/[^A-Z0-9-]/g, '').replace(/^-+/, '');
  let base = clean.length >= 3 ? clean.slice(0, 36) : '';
  if (!base) {
    const root = categoryCode.split('.')[0];
    const pre = PREFIX[root] ?? (root.length > 2 ? 'MOD' : 'SKU');
    const words = name.toUpperCase().replace(/[^A-Z0-9 ]/g, ' ').split(/\s+/).filter(Boolean);
    const mid = words.slice(0, 3).map((w) => (/^\d+$/.test(w) ? w : w[0])).join('') || 'NEW';
    base = `${pre}-${mid}`.slice(0, 36);
  }
  let code = base, n = 2;
  while (await one(`select 1 where sku_by_code($1) is not null`, [code])) code = `${base}-${n++}`;
  return code;
}

/** Full draft description: after create_sku and get_draft, so Claude knows the parameters and slots. */
export async function draftState(skuId: string) {
  const b = await getBundle(skuId);
  const v = b.version;
  const gen = getGenerator(v.generator_key);
  const shades = await rows<{ code: string; finish_code: string }>(`select code, finish_code from shade where status = 'current'`);
  const values = resolveParams(v.parameters);
  const hidden = new Set(gen?.hiddenParams?.(values) ?? []);
  return {
    sku: { code: b.sku.code, name: b.sku.name, kind: b.sku.kind, category: b.sku.category_code, brand: b.sku.brand ?? null, ...(b.sku.origin === 'concept' ? { origin: 'concept' } : {}) },
    version: { number: v.version_no, state: v.state },
    generator: gen ? { key: gen.key, label: gen.label } : null,
    size_mm: { width: v.width_mm ?? null, depth: v.depth_mm ?? null, height: v.height_mm ?? null },
    parameters: v.parameters.filter((p) => !hidden.has(p.key)).map((p) => ({
      key: p.key, value: p.default_value, ...(p.type === 'number' ? { range: [p.min_value, p.max_value], unit: p.unit } : {}),
      ...(p.type === 'enum' ? { options: p.options?.map((o) => o.value) } : {}), ...(p.scope === 'host' ? { set_by: 'room' } : {}),
      ...(v.evidence.some((e) => e.field_path === `param.${p.key}`) ? {} : { template_default: true }),
    })),
    finishes: v.slots.map((s) => ({
      slot: s.slot_key, label: s.label, shade: s.default_shade_code ?? null,
      allowed: shades.filter((sh) => s.options.some((o) => o.finish_code === sh.finish_code && (!o.shade_code || o.shade_code === sh.code))).map((sh) => sh.code),
    })),
    pricing: v.pricing_model ? { model: v.pricing_model, ...v.pricing } : null,
    ...(v.geometry?.composed ? { shape: v.geometry.composed } : {}),
    fits: v.interfaces,
    facts: Object.fromEntries(v.evidence.filter((e) => e.field_path.startsWith('spec.')).map((e) => [e.field_path.slice(5), e.value])),
    references: b.references.map((r) => ({ title: r.title, type: r.ref_type })),
    needs_confirmation: v.evidence.filter(needsCheck).map((e) => e.field_path),
    checklist: b.validation.filter((x) => x.level === 'error').map((x) => x.message),
  };
}

/** A preset after a change: where each part landed, its price, and what the checks found. */
async function presetState(skuId: string) {
  const b = await getBundle(skuId);
  const spec = b.version.geometry?.preset;
  const findings = (b.rules?.results ?? []).flatMap((r) => r.findings.map((f) => `${f.level}: ${f.message}`));
  return {
    sku: b.sku.code, name: b.sku.name, size_mm: { width: b.version.width_mm, depth: b.version.depth_mm, height: b.version.height_mm },
    price: b.version.pricing?.mrp ?? null,
    parts: (spec?.components ?? []).map((c, i) => `${i}: ${partLabel(spec!, i)} ${c.name}${c.place.at === 'start' ? '' : ` ${PLACE_LABEL[c.place.at]} ${partLabel(spec!, c.place.of)}`}`),
    findings, checklist: b.validation.filter((x) => x.level === 'error').map((x) => x.message),
  };
}

async function chatList(ctx: ToolContext) {
  return (await chatSkus(ctx.sessionId)).map((k) => ({ code: k.code, name: k.name, state: k.state, to_fix: k.errors, current: k.current }));
}

/** After an edit, only what changed and what is left: the full draft is a get_draft away. Keeps every later call smaller. */
async function brief(skuId: string) {
  const b = await getBundle(skuId);
  return {
    checklist: b.validation.filter((x) => x.level === 'error').map((x) => x.message),
    needs_confirmation: b.version.evidence.filter(needsCheck).map((e) => e.field_path),
  };
}

const short = (xs: string[], n = 4) => (xs.length > n ? `${xs.slice(0, n).join(', ')} +${xs.length - n} more` : xs.join(', '));

// ----------------------------------------------------- edits on a draft --

type Applied = { applied: string[]; rejected: { item: string; reason: string }[] };

interface Cited { user: boolean; refId: string | null; missing: boolean; label: string; /** the PDF's text layer, to check the value against; null for photos and scans */ text: PdfText | null }

async function refFor(ctx: ToolContext, bundle: Bundle, source: string): Promise<Cited> {
  const label = source.trim().toUpperCase();
  const user = /^user$/i.test(source);
  if (user) return { user, refId: null, missing: false, label, text: null };
  const refId = await referenceFor(ctx.sessionId, bundle.sku.id, source, ctx.actor);
  const file = (await attachments(ctx.sessionId)).find((a) => a.label === label);
  let text: PdfText | null = null;
  if (file?.mime_type === 'application/pdf') {
    const ix = await pdfIndex(file.storage_key).catch(() => null);
    if (ix && !isScanned(ix)) text = { pages: ix.text };
  } else if (file?.mime_type.startsWith('text/')) {
    // a link read into the chat (or a text file): a value cited to it must appear in it
    try { text = { pages: [readStored(file.storage_key).toString('utf8')] }; } catch { /* missing file: the reference check catches it */ }
  }
  return { user, refId, missing: !refId, label, text };
}

const NUMERIC = /(_mm|_l|_w|_kg|^pricing\.\w+)$/;

async function applyValues(ctx: ToolContext, bundle: Bundle, d: Draft, values: z.infer<typeof Value>[], out: Applied) {
  for (const v of values) {
    const r = await refFor(ctx, bundle, v.source);
    if (r.missing) { out.rejected.push({ item: v.field_path, reason: `no file labelled ${v.source}` }); continue; }
    // a size estimated from a photo (PD, 12 Oct 2026): only a size, only from a photo or drawing (a page or a PDF's text
    // states sizes, and the person's are theirs), with what it was measured against; the Category checker confirms it
    if (v.estimated) {
      if (!SIZES.has(v.field_path)) { out.rejected.push({ item: v.field_path, reason: 'only a width, depth or height can be estimated from a photo' }); continue; }
      if (r.user || r.text) { out.rejected.push({ item: v.field_path, reason: r.user ? 'a size the person gives is theirs, not an estimate' : `${r.label} is text: record the size it states, not an estimate` }); continue; }
      if (!v.quote.trim()) { out.rejected.push({ item: v.field_path, reason: 'say in quote what the size was estimated against' }); continue; }
      const path = applyValue(d, { field_path: v.field_path, value: v.value, reference_id: r.refId, locator: `estimated from ${r.label}`, quote: v.quote, confidence: 'low' },
        { method: 'estimated', agent_run_id: ctx.runId }, bundle.sku.kind, await types());
      if (path) out.applied.push(`${fieldLabel(v.field_path)} about ${v.value} (estimated from ${r.label})`);
      else out.rejected.push({ item: v.field_path, reason: `not a valid value or field for a ${bundle.sku.kind} SKU` });
      continue;
    }
    let checked = false;
    if (r.text) {
      const n = Number(v.value.replace(/,/g, ''));
      const stated = NUMERIC.test(v.field_path) && Number.isFinite(n) ? numberStated(r.text, n, v.locator) : phraseStated(r.text, [v.value, v.quote]);
      if (v.field_path === 'name') checked = !!stated;                      // a name is often reworded: kept, checked when stated
      else if (!stated) { out.rejected.push({ item: v.field_path, reason: notStated(r.label, `${fieldLabel(v.field_path)} ${v.value}`) }); continue; }
      else checked = true;
    }
    const path = applyValue(d, {
      field_path: v.field_path, value: v.value, reference_id: r.refId,
      locator: r.user ? 'chat' : v.locator || null, quote: v.quote || null, confidence: v.confidence,
    }, originFor(v.source, ctx, checked), bundle.sku.kind, await types());
    if (path) out.applied.push(`${fieldLabel(v.field_path)} ${v.value}${r.user ? ' (you)' : ` (${v.source.toUpperCase()})`}`);
    else out.rejected.push({ item: v.field_path, reason: `not a valid value or field for a ${bundle.sku.kind} SKU` });
  }
}

async function applyParams(ctx: ToolContext, bundle: Bundle, d: Draft, values: z.infer<typeof Param>[], out: Applied) {
  let changed = false;
  for (const v of values) {
    const p = d.body.parameters.find((x) => x.key === v.key);
    if (!p) { out.rejected.push({ item: v.key, reason: `no parameter ${v.key}; available: ${d.body.parameters.map((x) => x.key).join(', ')}` }); continue; }
    const r = await refFor(ctx, bundle, v.source);
    if (r.missing) { out.rejected.push({ item: v.key, reason: `no file labelled ${v.source}` }); continue; }
    // counts and yes/no features are read off the drawing itself, so the text can't confirm them
    const checkable = !!r.text && p.type !== 'boolean' && p.unit !== 'count';
    if (checkable && r.text) {
      const n = Number(v.value.replace(/,/g, ''));
      const o = p.options?.find((x) => x.value === v.value || x.label.toLowerCase() === v.value.toLowerCase());
      const stated = p.type === 'number'
        ? Number.isFinite(n) && numberStated(r.text, n)
        : phraseStated(r.text, o ? [o.value, o.label, ...(/\(([^)]*)\)/.exec(o.label)?.[1].split('/') ?? [])] : [v.value]);
      if (!stated) { out.rejected.push({ item: v.key, reason: notStated(r.label, `${p.label} ${o?.label ?? v.value}`) }); continue; }
    }
    let val: ParamValue;
    if (p.type === 'number') {
      const n = Number(v.value.replace(/,/g, ''));
      if (!Number.isFinite(n)) { out.rejected.push({ item: v.key, reason: 'not a number' }); continue; }
      if ((p.min_value != null && n < p.min_value) || (p.max_value != null && n > p.max_value)) {
        out.rejected.push({ item: v.key, reason: `${p.label} must be ${p.min_value} to ${p.max_value}${p.unit && p.unit !== 'count' ? ` ${p.unit}` : ''}` }); continue;
      }
      val = n;
    } else if (p.type === 'enum') {
      const o = p.options?.find((x) => x.value === v.value || x.label.toLowerCase() === v.value.toLowerCase());
      if (!o) { out.rejected.push({ item: v.key, reason: `options are ${p.options?.map((x) => x.value).join(', ')}` }); continue; }
      val = o.value;
    } else if (p.type === 'boolean') val = /^(true|yes|1)$/i.test(v.value);
    else val = v.value;
    p.default_value = val;
    const origin = originFor(v.source, ctx, checkable);
    upsertEv(d.body, {
      field_path: `param.${p.key}`, value: val, reference_id: r.refId, locator: r.user ? 'chat' : null, quote: v.reason || null,
      method: origin.method, confidence: 'medium', agent_run_id: ctx.runId,
      confirmed_by: origin.confirmed_by ?? null, confirmed_at: origin.confirmed_by ? new Date().toISOString() : null,
    });
    out.applied.push(`${p.label} ${String(val)}`);
    changed = true;
  }
  const g = getGenerator(d.body.generator_key);
  if (g?.mountFor && changed) d.body.mount = g.mountFor(resolveParams(d.body.parameters));
}

async function applyFinish(ctx: ToolContext, bundle: Bundle, d: Draft, f: z.infer<typeof Finish>, out: Applied) {
  const slot = d.body.slots.find((s) => s.slot_key === f.slot_key);
  if (!slot) { out.rejected.push({ item: f.slot_key, reason: `no finish slot ${f.slot_key}; slots are ${d.body.slots.map((s) => s.slot_key).join(', ') || 'none'}` }); return; }
  const shade = await one<{ code: string; name: string; finish_code: string }>(`select code, name, finish_code from shade where code = $1 and status = 'current'`, [f.shade_code]);
  if (!shade) { out.rejected.push({ item: f.slot_key, reason: `unknown shade ${f.shade_code}; use a code from the list` }); return; }
  const allowed = getGenerator(d.body.generator_key)?.slots.find((t) => t.slot_key === slot.slot_key)?.finishes;
  if (allowed && !allowed.includes(shade.finish_code)) { out.rejected.push({ item: f.slot_key, reason: `${slot.label} takes only ${allowed.join(', ')} finishes; ${shade.name} is ${shade.finish_code}` }); return; }
  const r = await refFor(ctx, bundle, f.source);
  if (r.missing) { out.rejected.push({ item: f.slot_key, reason: `no file labelled ${f.source}` }); return; }
  if (r.text && !phraseStated(r.text, [shade.name])) { out.rejected.push({ item: f.slot_key, reason: notStated(r.label, `the shade ${shade.name}`) }); return; }
  if (!slot.options.some((o) => o.finish_code === shade.finish_code && (!o.shade_code || o.shade_code === shade.code)))
    slot.options = [...slot.options, { finish_code: shade.finish_code, shade_code: shade.code }];
  slot.default_shade_code = shade.code;
  const origin = originFor(f.source, ctx, !!r.text);
  upsertEv(d.body, {
    field_path: `slot.${slot.slot_key}`, value: shade.code, reference_id: r.refId,
    locator: r.user ? 'chat' : null, method: origin.method, confidence: 'medium', agent_run_id: ctx.runId,
    confirmed_by: origin.confirmed_by ?? null, confirmed_at: origin.confirmed_by ? new Date().toISOString() : null,
  });
  out.applied.push(`${slot.label} ${shade.name}`);
}

/** Apply a batch of edits to one draft and save once. */
async function edit(ctx: ToolContext, bundle: Bundle, e: { values?: z.infer<typeof Value>[]; params?: z.infer<typeof Param>[]; finishes?: z.infer<typeof Finish>[] }): Promise<Applied> {
  const d = toDraft(bundle.sku, bundle.version);
  const out: Applied = { applied: [], rejected: [] };
  if (e.values?.length) await applyValues(ctx, bundle, d, e.values, out);
  if (e.params?.length) await applyParams(ctx, bundle, d, e.params, out);
  for (const f of e.finishes ?? []) await applyFinish(ctx, bundle, d, f, out);
  if (out.applied.length) await saveDraft(bundle.version.id, d.sku, d.body, ctx.actor);
  return out;
}

function editOutcome(code: string, out: Applied, extra: unknown): ToolOutcome {
  const rejected = out.rejected.map((r) => `${r.item}: ${r.reason}`);
  return {
    ok: out.applied.length > 0 || rejected.length === 0,
    summary: out.applied.length
      ? `${code}: set ${short(out.applied)}${rejected.length ? `; skipped ${rejected.length} (${short(rejected, 2)})` : ''}`
      : rejected.length ? `${code}: nothing set (${short(rejected, 3)})` : `${code}: nothing to change`,
    result: { sku: code, applied: out.applied, rejected: out.rejected, ...(extra as object) },
  };
}

// --------------------------------------------------------------- variants --

/** "MOD-GPB-600" and "Base unit 600 mm" become "MOD-GPB-800" and "Base unit 800 mm". */
function variantNaming(code: string, name: string, from: number, to: number) {
  const base = code.replace(new RegExp(`-${from}$`), '');
  const re = new RegExp(`\\b${from}(\\s*mm)?\\b`);
  return { code: `${base}-${to}`, name: re.test(name) ? name.replace(re, `${to}$1`) : `${name}, ${to} mm wide` };
}

/** A new SKU in this chat copied from another: the same model, parameters, finishes and references, so every copied
 *  value keeps its citation; evidence `drop` names is left behind for the copy to get its own. Not saved yet. */
async function copySku(ctx: ToolContext, src: Bundle, code: string, name: string, comment: string, drop: (fieldPath: string) => boolean) {
  const skuId = await createSku({
    code, name, kind: src.sku.kind, category_code: src.sku.category_code, generator_key: src.version.generator_key,
    brand: src.sku.brand ?? null, origin: src.sku.origin,
  }, ctx.actor, comment);
  await addChatSku(ctx.sessionId, skuId);
  const refMap = new Map<string, string>();
  for (const r of src.references) {
    const copy = await one<{ id: string }>(
      `insert into reference_doc (sku_id, asset_id, ref_type, title, url, source_path, notes, added_by)
       select $2, asset_id, ref_type, title, url, source_path, notes, $3 from reference_doc where id = $1 returning id`, [r.id, skuId, ctx.actor]);
    if (copy) refMap.set(r.id, copy.id);
  }
  const fresh = await getBundle(skuId);
  const d = toDraft(fresh.sku, fresh.version);
  const body = structuredClone(toDraft(src.sku, src.version).body);
  body.evidence = body.evidence
    .filter((e) => e.method !== 'derived' && e.field_path !== 'name' && !drop(e.field_path))
    .map((e) => ({ ...e, reference_id: e.reference_id ? refMap.get(e.reference_id) ?? null : null }));
  return { skuId, fresh, d, body };
}

async function makeVariant(ctx: ToolContext, src: Bundle, width: number): Promise<string> {
  const from = Number(src.version.parameters.find((p) => p.key === 'width_mm')?.default_value);
  const n = variantNaming(src.sku.code, src.sku.name, from, width);
  const code = await uniqueCode(src.sku.category_code, n.name, n.code);
  const { fresh, d, body } = await copySku(ctx, src, code, n.name,
    `Width variant of ${src.sku.code}, made ${ctx.by === 'rules' ? 'by rules' : 'with Claude'} in chat ${ctx.sessionId.slice(0, 8)}`, (f) => f === 'param.width_mm');
  const w = body.parameters.find((p) => p.key === 'width_mm')!;
  w.default_value = width;
  upsertEv(body, {
    field_path: 'param.width_mm', value: width, reference_id: null, locator: 'chat', quote: `${width} mm variant of ${src.sku.code}`,
    method: 'manual', confidence: 'high', agent_run_id: ctx.runId, confirmed_by: ctx.actor, confirmed_at: new Date().toISOString(),
  });
  // library modules keep their definition; an uploaded model stays with the original
  d.body = { ...body, geometry: { ...d.body.geometry, ...(body.geometry?.module ? { module: body.geometry.module } : {}) } };
  await saveDraft(fresh.version.id, d.sku, d.body, ctx.actor);
  return code;
}

const SIZE_WORDS: [RegExp, string][] = [[/super\s*king/i, 'SK'], [/king/i, 'K'], [/queen/i, 'Q'], [/double/i, 'D'], [/single/i, 'S']];
/** "Alora bed, Queen" and HL-BED-ALORA-Q become "Alora bed, King" and HL-BED-ALORA-K. */
function sizeNaming(code: string, name: string, label: string) {
  const short = SIZE_WORDS.find(([re]) => re.test(label))?.[1] ?? label.toUpperCase().replace(/[^A-Z0-9]+/g, '').slice(0, 8);
  const base = code.replace(/-(SK|K|Q|D|S|SINGLE|DOUBLE|QUEEN|KING)$/i, '');
  const stem = name.replace(/,?\s*\(?(super\s*king|king|queen|double|single)( size)?\)?\s*$/i, '').trim();
  return { code: `${base}-${short}`, name: `${stem}, ${label}` };
}

/** A bought-in SKU's other size: the copy, its own size and price applied (cited and checked), or taken back when
 *  neither a size nor a price is accepted, so no size exists without a source. */
async function makeSizeVariant(ctx: ToolContext, src: Bundle, size: { label: string; name: string; values: z.infer<typeof Value>[] }) {
  const n = sizeNaming(src.sku.code, src.sku.name, size.label);
  const name = size.name.trim() || n.name;
  const code = await uniqueCode(src.sku.category_code, name, n.code);
  const { skuId, fresh, d, body } = await copySku(ctx, src, code, name,
    `${size.label} of ${src.sku.code}, made with Claude in chat ${ctx.sessionId.slice(0, 8)}`, (f) => SIZES.has(f) || f.startsWith('pricing'));
  const { model: _uploaded, ...geometry } = body.geometry ?? {};          // an uploaded model is drawn at the first size: it stays there
  d.body = { ...body, width_mm: null, depth_mm: null, height_mm: null, pricing: {}, geometry: { ...d.body.geometry, ...geometry } };
  await saveDraft(fresh.version.id, d.sku, d.body, ctx.actor);
  const out = await edit(ctx, await getBundle(skuId), { values: size.values });
  if (!out.applied.length) {
    await db.query(`delete from sku where id = $1 and not exists (select 1 from sku_version v where v.sku_id = $1 and v.state in ('published', 'superseded'))`, [skuId]);
    await db.query(`update creator_session set sku_id = $2 where id = $1`, [ctx.sessionId, src.sku.id]);
    return { code: null, label: size.label, out };
  }
  return { code, label: size.label, out };
}

// ------------------------------------------------------------- dispatch --

export async function executeTool(ctx: ToolContext, name: string, rawInput: unknown): Promise<ToolOutcome> {
  const schema = Inputs[name as keyof typeof Inputs];
  if (!schema) return { ok: false, summary: `Unknown tool ${name}`, result: { error: `Unknown tool ${name}` } };
  const parsed = schema.safeParse(rawInput ?? {});
  if (!parsed.success) {
    return { ok: false, summary: `${name}: input not understood`, result: { error: 'INVALID_INPUT', issues: parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`), received: rawInput } };
  }
  try {
    return await run(ctx, name, parsed.data);
  } catch (err) {
    const msg = err instanceof ToolError || err instanceof HttpError ? err.message : (err as { code?: string }).code ? (err as Error).message : null;
    if (!msg) throw err;
    return { ok: false, summary: `${name}: ${msg}`, result: { error: msg } };
  }
}

/** Words with which the person asks for a separate SKU although a live one covers the size. */
const SEPARATE = /\b(anyway|separate (sku|unit|code|copy)|own (sku|code)|new (sku|unit|code) (anyway|for)|duplicate|another copy|even though|regardless)\b/i;
async function wantsSeparate(ctx: ToolContext): Promise<boolean> {
  const msgs = await rows<{ text: string | null }>(`select display ->> 'text' as text from creator_message where session_id = $1 and kind = 'prompt'`, [ctx.sessionId]);
  return msgs.some((m) => SEPARATE.test(m.text ?? ''));
}

/** Nothing is created: a live unit already covers the ask, so the person is pointed to it (and shown a card that opens it). */
function useLive(u: LiveUnit, wish: Wish, widths?: number[]): ToolOutcome {
  const range = rangesText(u.axes), at = widths?.length ? `${widths.join(', ')} mm wide` : wishText(wish);
  return {
    ok: true,
    summary: `Already live: ${u.code}${at ? ` covers ${at}` : ''}, made to measure ${range}. Not created: use it`,
    result: {
      created: false,
      already_live: { code: u.code, name: u.name, made_to_measure: range, ...(at ? { asked: at } : {}), page: `/sku/${u.sku_id}` },
      say: `Create nothing. Tell the person, in your own words: "You should use ${u.code} (${u.name}) instead of creating a new unit. It is live and made to measure ${range}${at ? `, and what you asked for (${at}) is inside it` : ''}: pick it at that size in the design, no new SKU needed." Then finish.`,
    },
    reuse: reuseOf(u, widths?.length ? { width_mm: widths[0] } : wish),
  };
}

const safeClosure = (u: LiveUnit) => { try { return unitClosure(u); } catch { return null; } };

/** The parts of a preset that are not closed units, by version. */
async function openPartsOf(versionIds: string[]) {
  const out: { code: string; open: string[] }[] = [];
  for (const u of await unitsByVersion([...new Set(versionIds)])) { const c = safeClosure(u); if (c && c.applies && !c.closed) out.push({ code: u.code, open: c.open }); }
  return out;
}
const OPEN_PARTS_NOTE = 'Wardrobes, lofts, TV walls and cabinets are made closed unless the person asked for open shelves. Swap each of these for a closed unit before you reply: a Loft Box rather than a Loft Frame and Shutter; drawers or shutters rather than an open or open suspended cabinet; two closed units side by side (two 900 wide 3-drawer bases with their own tops for an 1800 TV console) when no closed one is wide enough. Say what you swapped. Keep an open one only when nothing closed does the job, and say so in your first sentence.';

async function run(ctx: ToolContext, name: string, input: unknown): Promise<ToolOutcome> {
  switch (name) {
    case 'find_modules': {
      const i = input as z.infer<typeof Inputs.find_modules>;
      const r = await searchModules({ q: i.query, brand: i.brand ?? 'HOMELANE', limit: 8 });
      const live = await liveUnitsOf(r.rows.map((m) => m.id));
      const closed = await Promise.all(r.rows.slice(0, 6).map((m) => moduleClosure(m.id).catch(() => null)));
      const list = r.rows.map((m, n) => ({
        id: m.id, code: m.code, name: m.name, class: m.module_class, construction: m.construction, fronts: m.layout,
        width_mm: [m.min_w, m.max_w], height_mm: [m.min_h, m.max_h], depth_mm: [m.min_d, m.max_d],
        ...(m.flags.gola ? { gola: true } : {}), ...(m.flags.corner ? { corner: true } : {}),
        ...(live.some((u) => u.module_id === m.id) ? { live_units: live.filter((u) => u.module_id === m.id).map((u) => ({ code: u.code, made_to_measure: rangesText(u.axes), ...(u.own_top ? { own_top: true } : {}) })) } : {}),
        ...(n < 6 && closedField(closed[n]) !== undefined ? { closed: closedField(closed[n]) } : {}),
      }));
      return {
        ok: true,
        summary: `Found ${r.total} library module${r.total === 1 ? '' : 's'} for "${i.query}"${list.length ? `: ${list.slice(0, 3).map((m) => m.code).join(', ')}${r.total > 3 ? ' ...' : ''}` : ''}`,
        result: { total: r.total, modules: list, ...(list.some((m) => 'live_units' in m) ? { live_note: 'A module with live_units is already in the catalogue and made to measure: for a size inside a live unit\'s made_to_measure range, create_from_module makes nothing and you tell the person to use that unit.' } : {}), ...(list.some((m) => (m as { closed?: unknown }).closed !== undefined && (m as { closed?: unknown }).closed !== true) ? { closed_note: 'closed true means a side panel each end, a top and fronts over the opening; otherwise it lists what is open. Prefer a closed module unless the person asked for open shelves.' } : {}), ...(r.total ? {} : { note: 'No match. Try fewer or different words (layout words like "2 drawer", "lift up", "tall", "gola" work well).' }) },
      };
    }

    case 'create_from_module': {
      const i = input as z.infer<typeof Inputs.create_from_module>;
      // sizes the person gave set the SKU's size, name and code from the start; file-cited sizes go through the checks below
      const dims: Record<string, number> = {};
      const rest = (i.parameters ?? []).filter((p) => {
        const n = Number(String(p.value).replace(/,/g, ''));
        if (/^(width|height|depth)_mm$/.test(p.key) && /^user$/i.test(p.source) && Number.isFinite(n)) { dims[p.key] = n; return false; }
        return true;
      });
      // a live unit made from this module that already covers the sizes asked is the answer: use it, do not make another
      let nearLive: { code: string; made_to_measure: string; misses: string[] }[] = [];
      const separate = !!i.allow_duplicate && await wantsSeparate(ctx);
      if (!separate) {
        const found = await liveCover(i.module_id, dims as Wish, !!i.own_top);
        if (found.hit) return useLive(found.hit.unit, dims as Wish);
        nearLive = found.near.map((c) => ({ code: c.unit.code, made_to_measure: rangesText(c.unit.axes), misses: c.cover.misses }));
      }
      const made = await createSkuFromModule(i.module_id, {
        ...dims, sized_by: Object.keys(dims).length ? 'user' : null,
        name: i.name || undefined, code: i.code || undefined, comment: `Built from the module library with Claude in chat ${ctx.sessionId.slice(0, 8)}`,
        own_top: i.own_top, category_code: i.category_code || undefined, allow_duplicate: separate,
      }, ctx.actor, ctx.runId).catch((e) => { if (e instanceof HttpError && e.status === 409) throw new ToolError(e.message); throw e; });
      i.parameters = rest;
      let files: string[] = [];
      await db.transaction(async (t) => {
        await addChatSku(ctx.sessionId, made.sku_id, t);
        await t.query(`update creator_session set title = coalesce(title, $2) where id = $1`, [ctx.sessionId, made.module.name]);
        files = await attachFilesTo(ctx.sessionId, made.sku_id, ctx.actor, i.files ?? null, t);
      });
      const out = (i.values?.length || i.parameters?.length || i.finishes?.length)
        ? await edit(ctx, await getBundle(made.sku_id), { values: i.values, params: i.parameters, finishes: i.finishes })
        : { applied: [], rejected: [] };
      const n = (await chatSkus(ctx.sessionId)).length;
      const closure = await moduleClosure(i.module_id, dims as Wish, !!i.own_top).catch(() => null);
      return {
        ok: true,
        summary: `Started ${made.code} from library module ${made.module.code} (${made.module.layout})${n > 1 ? ` (SKU ${n} in this chat)` : ''}${Object.keys(dims).length ? `; ${Object.entries(dims).map(([k, v]) => `${k.replace('_mm', '')} ${v}`).join(', ')} (you)` : ''}${out.applied.length ? `; set ${short(out.applied)}` : ''}${out.rejected.length ? `; skipped ${out.rejected.length}` : ''}${closure && closure.applies && !closure.closed ? `; OPEN: ${closure.open.join(', ')}` : ''}`,
        result: { sources: files, applied: out.applied, rejected: out.rejected, ...(await draftState(made.sku_id)), closed: closedField(closure), ...(openAdvice(closure) ? { open_advice: openAdvice(closure) } : {}), ...(nearLive.length ? { live_nearby: nearLive, live_note: 'Live units of this module exist, but none covers these sizes (outside their ranges), so this one was made.' } : {}), chat_skus: await chatList(ctx) },
      };
    }

    case 'create_sku': {
      const i = input as z.infer<typeof Inputs.create_sku>;
      const cat = await one<{ default_kind: string | null; name: string }>(`select default_kind, name from category where code = $1`, [i.category_code]);
      if (!cat) throw new ToolError(`Unknown category ${i.category_code}. Use a code from the list.`);
      // a concept with no generator named is laid out from parts (set_shape)
      const key = i.generator_key || (i.origin === 'concept' && (i.kind === 'fixed' || i.kind === 'site') ? COMPOSED_KEY : '');
      const g = key ? getGenerator(key) : undefined;
      if (key && !g) throw new ToolError(`Unknown generator ${key}.`);
      const code = await uniqueCode(i.category_code, i.name, i.code);
      const appliance = g?.key === 'proxy.appliance@1' ? APPLIANCE.find(([re]) => re.test(i.category_code))?.[1] : undefined;
      const skuId = await createSku({
        code, name: i.name, kind: i.kind, category_code: i.category_code, generator_key: g?.key ?? null,
        brand: i.brand || null, param_defaults: appliance ? { appliance } : undefined, origin: i.origin,
      }, ctx.actor, `Created with Claude in chat ${ctx.sessionId.slice(0, 8)}${i.origin === 'concept' ? ', a concept from an outside photo' : ''}`);
      await settleNewDraft(skuId, ctx.actor);
      let files: string[] = [];
      await db.transaction(async (t) => {
        await addChatSku(ctx.sessionId, skuId, t);
        await t.query(`update creator_session set title = coalesce(title, $2) where id = $1`, [ctx.sessionId, i.name]);
        files = await attachFilesTo(ctx.sessionId, skuId, ctx.actor, i.files ?? null, t);
      });
      const out = (i.values?.length || i.parameters?.length || i.finishes?.length)
        ? await edit(ctx, await getBundle(skuId), { values: i.values, params: i.parameters, finishes: i.finishes })
        : { applied: [], rejected: [] };
      const n = (await chatSkus(ctx.sessionId)).length;
      const rejected = out.rejected.map((r) => `${r.item}: ${r.reason}`);
      return {
        ok: true,
        summary: `Started ${code} · ${i.kind}${i.origin === 'concept' ? ' · concept' : ''} · ${cat.name}${g ? ` · ${g.label}` : ''}${n > 1 ? ` (SKU ${n} in this chat)` : ''}${out.applied.length ? `; set ${short(out.applied)}` : ''}${rejected.length ? `; skipped ${rejected.length}` : ''}`,
        result: { sources: files, applied: out.applied, rejected: out.rejected, ...(await draftState(skuId)), chat_skus: await chatList(ctx) },
      };
    }

    case 'set_shape': {
      const i = input as z.infer<typeof Inputs.set_shape>;
      const bundle = await editable(ctx, i.sku_code);
      const g = getGenerator(COMPOSED_KEY)!;
      if (!g.kinds.includes(bundle.sku.kind)) throw new ToolError(`${bundle.sku.code} is a ${bundle.sku.kind} SKU; a concept laid out from parts is fixed (bought ready-made) or site (built on site).`);
      const slack = 1.05;
      // a part that is always there, or only when closed, stays inside the box (the stated size); a part that appears only
      // when open (a recliner's footrest out) may reach past it, by up to the box's own size again
      const outside = i.parts.filter((p) => p.pose !== 'open' && (p.x < -1 || p.y < -1 || p.z < -1
        || p.x + p.w > i.design.w * slack || p.y + p.h > i.design.h * slack || p.z + p.d > i.design.d * slack)).map((p) => p.name);
      if (outside.length) throw new ToolError(`Parts outside the ${i.design.w} x ${i.design.h} x ${i.design.d} mm design box: ${short(outside, 5)}. Keep every part inside it: x from the left, y up from the underside, z from the back. A part that only shows when the item is open (a footrest pulled out, a flap folded down) may reach past it: give it pose "open", and the part that shows when it is shut pose "closed".`);
      const far = i.parts.filter((p) => p.pose === 'open' && (p.x < -i.design.w * 0.5 || p.y < -i.design.h * 0.5 || p.z < -i.design.d * 0.5
        || p.x + p.w > i.design.w * 2 || p.y + p.h > i.design.h * 2 || p.z + p.d > i.design.d * 2)).map((p) => p.name);
      if (far.length) throw new ToolError(`Open-pose parts reaching more than the design box's own size past it: ${short(far, 5)}. Check their x, y, z and sizes against what the page says the open size is.`);
      const d = toDraft(bundle.sku, bundle.version);
      if (d.body.generator_key !== COMPOSED_KEY) {
        d.body.generator_key = COMPOSED_KEY;
        d.body.parameters = structuredClone(g.params);
        d.body.evidence = d.body.evidence.filter((e) => !e.field_path.startsWith('param.'));
        const keep = new Map(d.body.slots.map((sl) => [sl.slot_key, sl]));
        d.body.slots = g.slots.map((sl, idx) => keep.get(sl.slot_key)
          ?? { slot_key: sl.slot_key, label: sl.label, substrate_code: null, default_shade_code: null, options: (sl.finishes ?? ['laminate']).map((f) => ({ finish_code: f, shade_code: null })), sort_order: idx });
        if (g.mountFor) d.body.mount = g.mountFor(resolveParams(d.body.parameters));
      }
      const first = !d.body.geometry?.composed;
      d.body.geometry = { ...d.body.geometry, composed: composedSpec(i.design, i.parts) };
      // an item with parts that move gets a Pose option (closed is the stated size); one without has none
      const moves = i.parts.some((p) => p.pose);
      d.body.parameters = d.body.parameters.filter((x) => x.key !== 'pose');
      if (moves) d.body.parameters.push({ key: 'pose', label: 'Pose', type: 'enum', scope: 'sku', default_value: 'closed',
        options: [{ value: 'closed', label: 'Closed (the stated size)' }, { value: 'open', label: 'Open (the footrest out, the flap down)' }] } as never);
      await saveDraft(bundle.version.id, d.sku, d.body, ctx.actor);
      const after = await getBundle(bundle.sku.id);
      const v = after.version, ir = buildGeometry(v);
      const irOpen = moves ? buildGeometry(v, { pose: 'open' }) : null;
      const stated = v.width_mm && v.height_mm && v.depth_mm;
      // the closed model is the stated size: say which side the layout falls short of or runs past it (more than 3%)
      const off = stated && ir ? ([['width', v.width_mm!, ir.bounds.w], ['height', v.height_mm!, ir.bounds.h], ['depth', v.depth_mm!, ir.bounds.d]] as const)
        .filter(([, want, got]) => Math.abs(got - want) / want > 0.03).map(([name, want, got]) => `${name} ${Math.round(got)} mm against the stated ${Math.round(want)}`) : [];
      return {
        ok: true,
        summary: `${bundle.sku.code}: laid out ${i.parts.length} part${i.parts.length > 1 ? 's' : ''}${stated ? `, built to ${v.width_mm} x ${v.height_mm} x ${v.depth_mm} mm` : ', no size stated yet'}`,
        result: {
          sku: bundle.sku.code, parts: i.parts.length, ...(first ? { new_model: true } : {}),
          built_mm: ir ? { w: Math.round(ir.bounds.w), h: Math.round(ir.bounds.h), d: Math.round(ir.bounds.d) } : null,
          ...(off.length ? { size_differs: off, size_advice: 'The closed model should come out at the stated size. Lay the parts out so they span it: the body, arms and legs to the stated depth and width, the tallest part to the stated height.' } : {}),
          ...(irOpen ? { open_mm: { w: Math.round(irOpen.bounds.w), h: Math.round(irOpen.bounds.h), d: Math.round(irOpen.bounds.d) }, pose_note: 'built_mm is the closed pose, the stated size. open_mm is the open pose: compare it with what the page says the open size is. look_at_model with pose "open" shows it.' } : {}),
          ...(stated ? {} : { note: 'No size is stated yet, so the parts are drawn at the design size. Ask the person for a link that states the size, or for the size itself.' }),
          ...(await brief(bundle.sku.id)),
        },
      };
    }

    case 'set_values': {
      const i = input as z.infer<typeof Inputs.set_values>;
      const bundle = await editable(ctx, i.sku_code);
      const out = await edit(ctx, bundle, { values: i.values });
      return editOutcome(bundle.sku.code, out, await brief(bundle.sku.id));
    }

    case 'set_parameters': {
      const i = input as z.infer<typeof Inputs.set_parameters>;
      const bundle = await editable(ctx, i.sku_code);
      const out = await edit(ctx, bundle, { params: i.values });
      return editOutcome(bundle.sku.code, out, await brief(bundle.sku.id));
    }

    case 'set_finish': {
      const i = input as z.infer<typeof Inputs.set_finish>;
      const bundle = await editable(ctx, i.sku_code);
      const out = await edit(ctx, bundle, { finishes: [i] });
      return editOutcome(bundle.sku.code, out, await brief(bundle.sku.id));
    }

    case 'make_variants': {
      const i = input as z.infer<typeof Inputs.make_variants>;
      const src = await getBundle(await targetSkuId(ctx, i.sku_code));
      const wp = src.version.parameters.find((p) => p.key === 'width_mm');
      if (src.sku.kind !== 'parametric' || !wp) throw new ToolError('Width variants work for modules (parametric SKUs) that have a width parameter.');
      // one code covers a library module's family at every width in its range (PD, 19 Oct 2026): no width variants
      if ((src.version.geometry as { module?: unknown } | null)?.module) {
        const range = [wp.min_value, wp.max_value].every((x) => x != null) ? `${wp.min_value} to ${wp.max_value} mm wide${wp.step && wp.step > 1 ? ` in ${wp.step} mm steps` : ''}` : 'its width range';
        return { ok: false, summary: `No variants made: ${src.sku.code} is one code for the family, made at any width ${range}. Each design sets its width; no SKU per width.`, result: { from: src.sku.code, made: [], notes: ['one code per family'], chat_skus: await chatList(ctx) } };
      }
      const current = Number(wp.default_value);
      const bad = i.widths.filter((w) => (wp.min_value != null && w < wp.min_value) || (wp.max_value != null && w > wp.max_value));
      // new SKUs only for widths the person asked for: a model must not invent a range
      const asked = new Set((await rows<{ text: string | null }>(`select display ->> 'text' as text from creator_message where session_id = $1 and kind = 'prompt'`, [ctx.sessionId]))
        .flatMap((r) => [...(r.text ?? '').matchAll(/\b\d{3,4}\b/g)].map((m) => Number(m[0]))));
      const unasked = ctx.by === 'rules' ? [] : i.widths.filter((w) => !asked.has(w) && !bad.includes(w));
      if (unasked.length) throw new ToolError(`The person has not asked for ${unasked.join(', ')} mm. Make variants only for widths they name; ask them which widths they want.`);
      // widths a live unit of this module already covers are that live unit, not new SKUs
      const mod = (src.version.geometry as { module?: { id?: number; own_top?: boolean } } | null)?.module;
      const covered: number[] = []; let coveredBy: LiveUnit | null = null;
      if (mod?.id && ctx.by !== 'rules' && !(await wantsSeparate(ctx))) {
        for (const w of [...new Set(i.widths)].filter((x) => x !== current && !bad.includes(x))) {
          const f = await liveCover(mod.id, { width_mm: w }, !!mod.own_top);
          if (f.hit) { covered.push(w); coveredBy ??= f.hit.unit; }
        }
      }
      const todo = [...new Set(i.widths)].filter((w) => w !== current && !bad.includes(w) && !covered.includes(w));
      if (coveredBy && covered.length && !todo.length) return useLive(coveredBy, {}, covered);
      const made: string[] = [];
      for (const w of todo) made.push(await makeVariant(ctx, src, w));
      const notes = [
        ...(coveredBy ? [`${covered.join(', ')} mm: not made, the live ${coveredBy.code} is already made to measure ${rangesText(coveredBy.axes)}`] : []),
        ...(bad.length ? [`${bad.join(', ')} mm is outside the ${wp.min_value} to ${wp.max_value} mm range`] : []),
        ...(i.widths.includes(current) ? [`${src.sku.code} is already ${current} mm`] : []),
      ];
      return {
        ok: made.length > 0,
        summary: made.length ? `Made ${made.length} width variant${made.length > 1 ? 's' : ''} of ${src.sku.code}: ${made.join(', ')}${notes.length ? `; ${notes.join('; ')}` : ''}` : `No variants made: ${notes.join('; ') || 'no new widths'}`,
        result: { from: src.sku.code, made, notes, chat_skus: await chatList(ctx) },
      };
    }

    case 'view_pages': {
      const i = input as z.infer<typeof Inputs.view_pages>;
      const file = (await attachments(ctx.sessionId)).find((a) => a.label.toUpperCase() === i.file.trim().toUpperCase());
      if (!file) throw new ToolError(`No file labelled ${i.file} in this chat.`);
      if (file.mime_type !== 'application/pdf') throw new ToolError(`${file.label} is not a PDF; it is already visible in full.`);
      const ix = await pdfIndex(file.storage_key);
      const pages = [...new Set(i.pages)].filter((p) => p >= 1 && p <= ix.pages).sort((a, b) => a - b);
      if (!pages.length) throw new ToolError(`${file.label} has pages 1 to ${ix.pages}.`);
      const shown = pages.slice(0, MAX_PAGES_PER_VIEW);
      const key = await pdfSubset(file.storage_key, file.file_name, shown);
      const more = pages.length > shown.length ? ` Only the first ${MAX_PAGES_PER_VIEW} are shown; ask again for ${pages.slice(MAX_PAGES_PER_VIEW).join(', ')}.` : '';
      return {
        ok: true,
        summary: `Looked at ${file.label} page${shown.length > 1 ? 's' : ''} ${shown.join(', ')}`,
        result: { file: file.label, pages: shown },
        content: [
          { type: 'text', text: `${file.label} ${file.file_name}: page${shown.length > 1 ? 's' : ''} ${shown.join(', ')} of ${ix.pages}, in order. Cite them as "${file.label} p.${shown[0]}".${more}${isScanned(ix) ? ' This PDF has no text layer.' : ''}` },
          { type: 'pdf_pages', storage_key: key, label: file.label, pages: shown },
        ],
      };
    }

    case 'set_recipe': {
      const i = input as z.infer<typeof Inputs.set_recipe>;
      const bundle = await editable(ctx, i.sku_code);
      const g = getGenerator(BED_RECIPE_KEY)!;
      if (!g.kinds.includes(bundle.sku.kind)) throw new ToolError(`${bundle.sku.code} is a ${bundle.sku.kind} SKU; a bed from a recipe is bought ready-made (fixed).`);
      const rc = i.recipe as BedRecipe;
      const ids = rc.finishes!.map((f) => f.id);
      if (new Set(ids).size !== ids.length) throw new ToolError('Give every fabric or finish its own id (f1, f2 ...).');
      const d = toDraft(bundle.sku, bundle.version);
      const first = !d.body.geometry?.recipe;
      if (d.body.generator_key !== BED_RECIPE_KEY) {
        d.body.generator_key = BED_RECIPE_KEY;
        d.body.parameters = structuredClone(g.params);
        d.body.evidence = d.body.evidence.filter((e) => !e.field_path.startsWith('param.'));
        d.body.slots = [];
        if (g.mountFor) d.body.mount = g.mountFor(resolveParams(d.body.parameters));
      }
      // the SKU offers the fabrics or finishes it is sold in; the one chosen before stays chosen when it still is one
      const fin = d.body.parameters.find((p) => p.key === 'finish')!;
      const was = String(fin.default_value);
      fin.options = rc.finishes!.map((f) => ({ value: f.id, label: f.name }));
      fin.default_value = ids.includes(was) ? was : ids[0];
      // a recipe is the model: a layout of parts from before would be drawn instead of it
      const { composed: _parts, ...geometry } = d.body.geometry ?? {};
      d.body.geometry = { ...geometry, recipe: rc };
      await saveDraft(bundle.version.id, d.sku, d.body, ctx.actor);
      const after = await getBundle(bundle.sku.id);
      const v = after.version, ir = buildGeometry(v);
      const stated = v.width_mm && v.depth_mm && v.height_mm;
      return {
        ok: true,
        summary: `${bundle.sku.code}: modelled as ${describeRecipe(rc).toLowerCase()}; ${rc.finishes!.length} fabric${rc.finishes!.length > 1 ? 's or finishes' : ' or finish'}`,
        result: {
          sku: bundle.sku.code, model: describeRecipe(rc), ...(first ? { new_model: true } : {}),
          built_mm: ir ? { w: Math.round(ir.bounds.w), d: Math.round(ir.bounds.d), h: Math.round(ir.bounds.h) } : null,
          ...(stated ? {} : { note: 'No size is stated yet, so it is drawn at the recipe\'s size. Record the size the page states with set_values.' }),
          finishes: rc.finishes!.map((f) => `${f.id} ${f.name}`),
          ...(await brief(bundle.sku.id)),
          next: 'look_at_model, then compare it with the photos.',
        },
      };
    }

    case 'make_size_variants': {
      const i = input as z.infer<typeof Inputs.make_size_variants>;
      const src = await getBundle(await targetSkuId(ctx, i.sku_code));
      if (src.sku.kind !== 'fixed') throw new ToolError(`Size variants are for bought-in (fixed) SKUs such as beds and sofas. ${src.sku.code} is ${src.sku.kind}${src.sku.kind === 'parametric' ? ': use make_variants for other widths' : ''}.`);
      const made: string[] = [], notes: string[] = [];
      const rejected: { item: string; reason: string }[] = [];
      for (const size of i.sizes) {
        const r = await makeSizeVariant(ctx, src, size);
        rejected.push(...r.out.rejected.map((x) => ({ item: `${size.label} ${x.item}`, reason: x.reason })));
        if (r.code) made.push(`${r.code} (${size.label}: ${short(r.out.applied, 4)})`);
        else notes.push(`${size.label} not made: nothing it states was accepted`);
      }
      return {
        ok: made.length > 0 && !rejected.length,
        summary: made.length ? `Made ${made.length} size${made.length > 1 ? 's' : ''} of ${src.sku.code}: ${made.map((m) => m.split(' (')[0]).join(', ')}${rejected.length ? `; skipped ${rejected.length}` : ''}` : `No sizes made of ${src.sku.code}`,
        result: { from: src.sku.code, made, rejected, notes, chat_skus: await chatList(ctx) },
      };
    }

    case 'read_page': {
      const i = input as z.infer<typeof Inputs.read_page>;
      let u: URL;
      try { u = new URL(i.url); } catch { throw new ToolError('That is not a web address.'); }
      const host = u.hostname.replace(/^www\./, '');
      const known = (await attachments(ctx.sessionId)).filter((a) => a.file_name.includes(tag(i.url)));
      if (known.length) {
        return { ok: true, summary: `${host}: already in this chat (${known.map((a) => a.label).join(', ')})`,
          result: { files: known.map((a) => `${a.label} ${a.file_name}`), note: 'Already read into this chat, with its photos: cite it by its label.' } };
      }
      let got: Awaited<ReturnType<typeof readLink>>;
      try { got = await readLink(ctx.sessionId, i.url, ctx.actor, i.photos ?? 6); }
      catch (e) { throw new ToolError(`Couldn't read ${host}: ${(e as Error).name === 'TimeoutError' ? 'the site took too long' : (e as Error).message}.`); }
      const all = await attachments(ctx.sessionId);
      const files = got.added.map((id) => all.find((a) => a.asset_id === id)).filter((a): a is NonNullable<typeof a> => !!a);
      // read by a tool, so already in front of Claude: not waiting to go with the next message
      await db.query(`update creator_attachment set prompted_at = now() where session_id = $1 and asset_id = any($2::uuid[])`, [ctx.sessionId, got.added]);
      const content: unknown[] = [];
      for (const a of files) {
        if (a.mime_type.startsWith('text/')) content.push({ type: 'text', text: `[${a.label}] ${a.file_name}\n${readStored(a.storage_key).toString('utf8').slice(0, 60_000)}` });
        else if (a.mime_type.startsWith('image/')) content.push({ type: 'text', text: `[${a.label}] ${a.file_name}` }, { type: 'stored_image', storage_key: a.storage_key, media_type: a.mime_type });
        else content.push({ type: 'text', text: `[${a.label}] ${a.file_name}: a PDF; call view_pages to see its pages.` });
      }
      const photos = files.filter((a) => a.mime_type.startsWith('image/'));
      const page = got.page.kind === 'html' ? got.page : null;
      return {
        ok: true,
        summary: `Read ${host}${page?.title ? `: ${page.title.slice(0, 60)}` : ''} (${files.map((a) => a.label).join(', ')})${photos.length ? `, ${photos.length} photo${photos.length > 1 ? 's' : ''}` : ''}${page && page.products.length > 1 ? `, ${page.products.length} products listed` : ''}`,
        result: { files: files.map((a) => `${a.label} ${a.file_name}`) },
        content,
        ...(photos[0] ? { image: `/files/${photos[0].storage_key}` } : {}),
      };
    }

    case 'look_at_model': {
      const i = input as z.infer<typeof Inputs.look_at_model>;
      const b = await getBundle(await targetSkuId(ctx, i.sku_code));
      const v = b.version;
      const overrides: Record<string, string> = {};
      let finishName = '';
      if (i.finish?.trim()) {
        const p = v.parameters.find((x) => x.key === 'finish');
        const o = p?.options?.find((x) => x.value === i.finish!.trim() || x.label.toLowerCase() === i.finish!.trim().toLowerCase());
        if (!o) throw new ToolError(p?.options?.length ? `${b.sku.code}'s fabrics and finishes are ${p.options.map((x) => `${x.value} ${x.label}`).join(', ')}.` : `${b.sku.code} has no fabric or finish to choose.`);
        overrides.finish = o.value; finishName = o.label;
      }
      if (i.pose) {
        if (!v.parameters.some((x) => x.key === 'pose')) throw new ToolError(`${b.sku.code} has no moving parts: lay some out with pose "open" or "closed" in set_shape first.`);
        overrides.pose = i.pose;
      }
      const ir = buildGeometry(v, overrides);
      if (!ir?.parts.length) throw new ToolError(`${b.sku.code} has no model to look at yet: give it a recipe (set_recipe), a layout of parts (set_shape) or a generator.`);
      // the photo it is compared with: the one named, or the SKU's first photo in this chat
      const files = await attachments(ctx.sessionId);
      const want = i.compare_with?.trim();
      let photo = want && !/^none$/i.test(want) ? files.find((f) => f.label.toUpperCase() === want.toUpperCase()) : undefined;
      if (want && !/^none$/i.test(want) && (!photo || !photo.mime_type.startsWith('image/'))) throw new ToolError(`${want} is not a photo in this chat.`);
      if (!want) {
        const refs = new Set((await rows<{ asset_id: string }>(`select asset_id from reference_doc where sku_id = $1 and asset_id is not null`, [b.sku.id])).map((r) => r.asset_id));
        photo = files.find((f) => refs.has(f.asset_id) && /^image\/(jpeg|png|webp)$/.test(f.mime_type));
      }
      const beside = photo ? await pictureRgba(readStored(photo.storage_key), 440).catch(() => undefined) : undefined;
      const views = i.views?.length ? [...new Set(i.views)] : (beside ? ['front', 'three_quarter'] : ['front', 'three_quarter', 'side']) as ViewName[];
      const pic = renderModel(ir, colorResolver(v.slots, await shadeColors()), views, 560, 440, beside);
      const a = await storeBuffer(Buffer.from(pic.png), `look ${b.sku.code} v${v.version_no}.png`, 'image/png', { sku: b.sku.code, views });
      const size = `${Math.round(ir.bounds.w)} x ${Math.round(ir.bounds.d)} x ${Math.round(ir.bounds.h)} mm (W x D x H)`;
      const left = beside && photo ? `left to right: ${photo.label} (the store's photo), then the model ${pic.views.slice(1).join(' and ')}` : `left to right: ${pic.views.join(', ')}`;
      return {
        ok: true,
        summary: `Looked at ${b.sku.code}${finishName ? ` in ${finishName}` : ''}${i.pose ? `, ${i.pose}` : ''}${beside && photo ? ` beside ${photo.label}` : ''}: ${views.map((x) => x.replace(/_/g, ' ')).join(', ')}`,
        result: { sku: b.sku.code, views, size },
        content: [
          { type: 'text', text: `${b.sku.code} as built, ${size}${finishName ? `, in ${finishName}` : ''}; ${left}. Mattress and bedding, where shown, are styling. ${beside ? 'Before anything else, list every difference you see between the photo and the model' : 'Compare it with the photos and list every difference'}: the outline and its curve, the pattern's count and size, the headboard's height against the bed, the base's height and shape, the legs or feet, the colour. Fix them with one set_recipe (or set_shape) and look again. Finish only when none is worth fixing, and say in your reply what still differs.` },
          { type: 'stored_image', storage_key: a.storage_key, media_type: 'image/png', look: true },
        ],
        image: `/files/${a.storage_key}`,
      };
    }

    case 'sample_colour': {
      const i = input as z.infer<typeof Inputs.sample_colour>;
      let buf: Buffer, from: string;
      if (i.file?.trim()) {
        const f = (await attachments(ctx.sessionId)).find((a) => a.label.toUpperCase() === i.file!.trim().toUpperCase());
        if (!f) throw new ToolError(`No file labelled ${i.file} in this chat.`);
        if (!f.mime_type.startsWith('image/')) throw new ToolError(`${f.label} is not a picture.`);
        buf = readStored(f.storage_key); from = f.label;
      } else if (i.url?.trim()) {
        let u: URL;
        try { u = new URL(i.url.trim()); } catch { throw new ToolError('That is not a web address.'); }
        if (!isPublic(u)) throw new ToolError('Only pictures on the public web can be read.');
        try {
          const r = await get(u.href, MAX_IMAGE);
          if (!r.type.startsWith('image/')) throw new Error(`it is ${r.type || 'not a picture'}`);
          buf = r.buf;
        } catch (e) { throw new ToolError(`Couldn't read that picture: ${(e as Error).message}.`); }
        from = u.pathname.split('/').pop() ?? u.hostname;
      } else throw new ToolError('Give a chat photo (file) or a picture\'s address (url).');
      let got: Awaited<ReturnType<typeof sampleColour>>;
      try { got = await sampleColour(buf, i.region); } catch (e) { throw new ToolError(`Couldn't read a colour from it: ${(e as Error).message}`); }
      return {
        ok: true,
        summary: `${from}${i.region ? ' (a region)' : ''}: ${got.hex}`,
        result: { hex: got.hex, from, picture_px: [got.width, got.height], sampled_px: got.pixels },
      };
    }

    case 'set_generator': {
      const i = input as z.infer<typeof Inputs.set_generator>;
      const bundle = await editable(ctx, i.sku_code);
      const g = getGenerator(i.generator_key);
      if (!g) throw new ToolError(`Unknown generator ${i.generator_key}.`);
      if (!g.kinds.includes(bundle.sku.kind)) throw new ToolError(`${g.label} does not make ${bundle.sku.kind} SKUs.`);
      const d = toDraft(bundle.sku, bundle.version);
      d.body.generator_key = g.key;
      d.body.parameters = structuredClone(g.params);
      d.body.evidence = d.body.evidence.filter((e) => !e.field_path.startsWith('param.'));
      const keep = new Map(d.body.slots.map((s) => [s.slot_key, s]));
      d.body.slots = g.slots.map((s, idx) => keep.get(s.slot_key) ?? { slot_key: s.slot_key, label: s.label, substrate_code: s.substrate_code ?? null, default_shade_code: null, options: [], sort_order: idx });
      if (g.mountFor) d.body.mount = g.mountFor(resolveParams(d.body.parameters));
      await saveDraft(bundle.version.id, d.sku, d.body, ctx.actor);
      return { ok: true, summary: `${bundle.sku.code}: switched to ${g.label}`, result: { ...(await draftState(bundle.sku.id)), chat_skus: await chatList(ctx) } };
    }

    case 'get_draft': {
      const i = input as z.infer<typeof Inputs.get_draft>;
      const s = await getSession(ctx.sessionId);
      if (!s.sku_id && !i.sku_code) return { ok: true, summary: 'No SKU yet', result: { sku: null, chat_skus: [], note: 'Call create_sku once you know what the item is.' } };
      const state = await draftState(await targetSkuId(ctx, i.sku_code));
      return { ok: true, summary: `Checked ${state.sku.code}: ${state.checklist.length} to fix`, result: { ...state, chat_skus: await chatList(ctx) } };
    }

    case 'find_live_skus': {
      const i = input as z.infer<typeof Inputs.find_live_skus>;
      const found = await searchLive(i.query, 10, !!i.include_in_progress);
      const units = await liveUnitsByCode(found.filter((x) => (x as { live?: boolean }).live !== false).map((x) => x.code));
      const list = found.map((x) => { const u = units.find((y) => y.code === x.code); const c = u ? safeClosure(u) : null; return u ? { ...x, made_to_measure: rangesText(u.axes), ...(u.own_top ? { own_top: true } : {}), ...(closedField(c) !== undefined ? { closed: closedField(c) } : {}) } : x; });
      return { ok: true, summary: `Found ${list.length} live SKU${list.length === 1 ? '' : 's'} for "${i.query}"${list.length ? `: ${list.slice(0, 3).map((x) => x.code).join(', ')}${list.length > 3 ? ' ...' : ''}` : ''}`,
        result: { skus: list, ...(list.some((x) => 'made_to_measure' in x) ? { note: 'made_to_measure is the sizes a live SKU is made at: a size inside it is that SKU, so use it instead of creating one. closed says whether it has a side panel each end, a top and fronts, or what is open.' } : {}), ...(list.length ? {} : { note: i.include_in_progress ? 'Nothing matches; try other words, or create the part from the module library.' : 'Nothing live matches. Try other words, include_in_progress for parts being made, or create the part from the module library.' }) } };
    }

    case 'create_preset': {
      const i = input as z.infer<typeof Inputs.create_preset>;
      const b = await createPreset({ name: i.name, code: i.code || undefined, room: i.room[0].toUpperCase() + i.room.slice(1), role: i.role, parts: i.parts.map((p, n) => ({ sku: p.sku, place: placeOf(p, n), y: p.y, size: p.size })) },
        ctx.actor, `Put together with Claude in chat ${ctx.sessionId.slice(0, 8)}`);
      await db.transaction(async (t) => {
        await addChatSku(ctx.sessionId, b.sku.id, t);
        await t.query(`update creator_session set title = coalesce(title, $2) where id = $1`, [ctx.sessionId, i.name]);
      });
      const st = await presetState(b.sku.id);
      const open = await openPartsOf(((b.version.geometry as { preset?: { components?: { version_id: string }[] } } | null)?.preset?.components ?? []).map((c) => c.version_id));
      return { ok: true, summary: `Put together ${b.sku.code} from ${i.parts.length} live SKUs${st.price ? `, ${'\u20b9'}${st.price.toLocaleString('en-IN')}` : ''}${st.findings.length ? `; ${st.findings.length} to look at` : ''}${open.length ? `; OPEN: ${open.map((o) => o.code).join(', ')}` : ''}`,
        result: { ...st, ...(open.length ? { open_parts: open, open_note: OPEN_PARTS_NOTE } : {}), chat_skus: await chatList(ctx) } };
    }

    case 'set_preset_parts': {
      const i = input as z.infer<typeof Inputs.set_preset_parts>;
      const bundle = await editable(ctx, i.sku_code);
      if (bundle.version.generator_key !== PRESET_KEY) throw new ToolError(`${bundle.sku.code} is not a preset.`);
      const parts = [];
      for (const [n, p] of i.parts.entries()) parts.push(await liveComponent(p.sku, placeOf(p, n), p.y, p.size));
      const d = toDraft(bundle.sku, bundle.version);
      d.body.geometry = { ...d.body.geometry, preset: { ...(d.body.geometry?.preset ?? {}), components: parts } };
      await partReferences(bundle.sku.id, parts, ctx.actor);
      await saveDraft(bundle.version.id, d.sku, d.body, ctx.actor);
      const st = await presetState(bundle.sku.id);
      const open = await openPartsOf(parts.map((c) => c.version_id));
      return { ok: true, summary: `${bundle.sku.code}: ${parts.length} parts${st.price ? `, ${'\u20b9'}${st.price.toLocaleString('en-IN')}` : ''}${st.findings.length ? `; ${st.findings.length} to look at` : ''}${open.length ? `; OPEN: ${open.map((o) => o.code).join(', ')}` : ''}`, result: { ...st, ...(open.length ? { open_parts: open, open_note: OPEN_PARTS_NOTE } : {}) } };
    }

    case 'finish': {
      const i = input as z.infer<typeof Inputs.finish>;
      return { ok: true, summary: 'Replied', result: { reply: i.reply } };
    }
  }
  return { ok: false, summary: `Unknown tool ${name}`, result: { error: 'unknown tool' } };
}

/** Tools that only show Claude something: a turn never ends on them. */
export const LOOKUP_TOOLS = new Set(['view_pages', 'get_draft', 'find_modules', 'find_live_skus', 'read_page', 'look_at_model', 'sample_colour']);

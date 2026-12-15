// Claude extraction agent: reads the SKU's reference files (PDF drawings and
// spec sheets as documents, product photos as images) and returns proposed
// field values, each citing its source. Nothing is written to the SKU here;
// the creator shows proposals and a person applies and confirms them.

import type Anthropic from '@anthropic-ai/sdk';
import { GENERATORS, type ExtractedField, type ExtractionResult } from '@sku/core';
import { z } from 'zod';
import { config } from '../../config.js';
import { apiErrorMessage, costUsd, requestOptions, streamFinal, usageOf } from '../ai.js';

export interface ClaudeSource {
  label: string;          // R1, R2 ... (how Claude cites it)
  reference_id: string;
  title: string;
  ref_type: string;
  kind: 'pdf' | 'image' | 'text' | 'url';
  mime?: string;
  data?: Buffer;          // pdf / image bytes
  text?: string;          // text sources
  url?: string;
}

export interface ClaudeContext {
  sku: { code: string; name: string; kind: string; category_code: string; brand?: string | null };
  categories: { code: string; name: string; default_kind: string | null }[];
}

const SYSTEM = `You extract catalogue data for HomeLane's SKU Creator from reference material: CID/PID drawings, spec sheets, brochures and product photos.

Rules:
- Report only values the sources state. Never infer, estimate or fill gaps. A value that is not stated is left out; that is a correct answer.
- Every field cites its source label (R1, R2 ...), a locator (page number, table name or image region) and a short verbatim quote of the text it came from.
- Dimensions are millimetres. Convert cm or inches and keep the original units in the quote.
- Keep product dimensions, installation cutout/niche dimensions and packaging dimensions apart. Ignore packaging.
- From photos you may describe visible features (seat count, arm style, door layout, handle type) for the generator parameters, but a dimension counts only if it is printed in the image.
- Confidence: high when the value is labelled unambiguously; medium when the label or order must be read from context; low otherwise.

Field paths you may use:
- name, brand
- width_mm, depth_mm, height_mm (product outer size)
- cutout.w_mm, cutout.h_mm, cutout.d_mm (the opening the product needs, when it is built in)
- pricing.mrp (INR, a stated MRP or list price only)
- spec.<snake_case_name> for other stated facts (capacity_l, power_w, weight_kg, model_number, material, colour, warranty_years ...)

Also suggest how the SKU should be modelled: its kind, category and geometry generator from the lists given, and generator parameter values that match what the sources show. Explain the suggestion in one or two sentences.`;

const OUTPUT_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['suggestion', 'fields', 'notes'],
  properties: {
    suggestion: {
      type: 'object',
      additionalProperties: false,
      required: ['kind', 'category_code', 'generator_key', 'name', 'brand', 'rationale', 'generator_params'],
      properties: {
        kind: { type: 'string', enum: ['parametric', 'hosted', 'fixed', 'surface', 'unknown'] },
        category_code: { type: 'string', description: 'A category code from the list, or empty' },
        generator_key: { type: 'string', description: 'A generator key from the list, or empty' },
        name: { type: 'string', description: 'Product name as stated, or empty' },
        brand: { type: 'string', description: 'Brand as stated, or empty' },
        rationale: { type: 'string' },
        generator_params: {
          type: 'array',
          items: {
            type: 'object',
            additionalProperties: false,
            required: ['key', 'value', 'reason'],
            properties: { key: { type: 'string' }, value: { type: 'string' }, reason: { type: 'string' } },
          },
        },
      },
    },
    fields: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['field_path', 'value', 'reference', 'locator', 'quote', 'confidence'],
        properties: {
          field_path: { type: 'string' },
          value: { type: 'string', description: 'Numbers as plain digits, e.g. 595' },
          reference: { type: 'string', description: 'Source label, e.g. R1' },
          locator: { type: 'string' },
          quote: { type: 'string' },
          confidence: { type: 'string', enum: ['high', 'medium', 'low'] },
        },
      },
    },
    notes: { type: 'array', items: { type: 'string' }, description: 'Conflicts between sources, unreadable pages, anything a reviewer should know' },
  },
} as const;

const Output = z.object({
  suggestion: z.object({
    kind: z.enum(['parametric', 'hosted', 'fixed', 'surface', 'unknown']),
    category_code: z.string(),
    generator_key: z.string(),
    name: z.string(),
    brand: z.string(),
    rationale: z.string(),
    generator_params: z.array(z.object({ key: z.string(), value: z.string(), reason: z.string() })),
  }),
  fields: z.array(z.object({
    field_path: z.string(),
    value: z.string(),
    reference: z.string(),
    locator: z.string(),
    quote: z.string(),
    confidence: z.enum(['high', 'medium', 'low']),
  })),
  notes: z.array(z.string()),
});

export class ExtractionError extends Error {}

/** Turn API failures into messages a catalogue manager can act on. */
async function callClaude<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (err) {
    const msg = apiErrorMessage(err, 'these references');
    if (msg) throw new ExtractionError(msg);
    throw err;
  }
}

function catalogueBrief(ctx: ClaudeContext): string {
  const gens = GENERATORS.map((g) => {
    const ps = g.params.map((p) => p.type === 'enum'
      ? `${p.key} (${p.options!.map((o) => o.value).join('|')})`
      : p.type === 'number' ? `${p.key} (${p.min_value}-${p.max_value} ${p.unit ?? ''})`.replace(' )', ')') : `${p.key} (${p.type})`).join(', ');
    return `- ${g.key} [${g.kinds.join('/')}] ${g.label}: ${ps}`;
  }).join('\n');
  const cats = ctx.categories.map((c) => `- ${c.code}: ${c.name}${c.default_kind ? ` [${c.default_kind}]` : ''}`).join('\n');
  return `SKU being built: ${ctx.sku.code} "${ctx.sku.name}" (kind ${ctx.sku.kind}, category ${ctx.sku.category_code}${ctx.sku.brand ? `, brand ${ctx.sku.brand}` : ''}).\n\nCategories:\n${cats}\n\nGeometry generators and their parameters:\n${gens}`;
}

export async function claudeExtract(sources: ClaudeSource[], ctx: ClaudeContext): Promise<{
  result: Omit<ExtractionResult, 'agent_run_id'>; usage: { input_tokens: number; output_tokens: number; cost_usd: number }; model: string;
}> {
  const content: Anthropic.Beta.BetaContentBlockParam[] = [];
  const skipped: string[] = [];
  for (const s of sources) {
    const head = `[${s.label}] ${s.title} (${s.ref_type})`;
    if (s.kind === 'pdf' && s.data) {
      if (s.data.length > 20 * 1024 * 1024) { skipped.push(`${s.label} skipped: PDF over 20 MB`); continue; }
      content.push({ type: 'text', text: head });
      content.push({ type: 'document', title: s.title, source: { type: 'base64', media_type: 'application/pdf', data: s.data.toString('base64') } });
    } else if (s.kind === 'image' && s.data && s.mime) {
      if (s.data.length > 5 * 1024 * 1024) { skipped.push(`${s.label} skipped: image over 5 MB`); continue; }
      content.push({ type: 'text', text: head });
      content.push({ type: 'image', source: { type: 'base64', media_type: s.mime as 'image/jpeg' | 'image/png' | 'image/gif' | 'image/webp', data: s.data.toString('base64') } });
    } else if (s.kind === 'text' && s.text) {
      content.push({ type: 'text', text: `${head}\n${s.text.slice(0, 60_000)}` });
    } else if (s.kind === 'url') {
      content.push({ type: 'text', text: `${head}\nURL (not fetched; cite only if other sources repeat it): ${s.url}` });
    }
  }
  if (!content.length) throw new ExtractionError('None of the references can be read by Claude. Upload a PDF, an image or a text file.');
  content.push({ type: 'text', text: `${catalogueBrief(ctx)}\n\nExtract the fields these sources state, and suggest how to model this SKU.` });

  const msg = await callClaude(() => streamFinal({
    model: config.ai.model,
    max_tokens: 16000,
    ...requestOptions(config.ai.model, config.ai.effort, { format: OUTPUT_SCHEMA as unknown as Record<string, unknown> }),
    system: SYSTEM,
    messages: [{ role: 'user', content }],
  }));

  if (msg.stop_reason === 'refusal') throw new ExtractionError('Claude declined to read these sources.');
  if (msg.stop_reason === 'max_tokens') throw new ExtractionError('The extraction ran out of room. Try fewer or smaller references.');
  const text = msg.content.filter((b): b is Anthropic.Beta.BetaTextBlock => b.type === 'text').map((b) => b.text).join('');
  let parsed: z.infer<typeof Output>;
  try {
    parsed = Output.parse(JSON.parse(text));
  } catch {
    throw new ExtractionError('Claude returned output that did not match the expected shape.');
  }

  const byLabel = new Map(sources.map((s) => [s.label, s.reference_id]));
  const fields: ExtractedField[] = parsed.fields.map((f) => {
    const numeric = /(_mm|^pricing\.mrp|_l|_w|_kg)$/.test(f.field_path) && /^-?\d+(\.\d+)?$/.test(f.value.replace(/,/g, ''));
    return {
      field_path: f.field_path,
      value: numeric ? Number(f.value.replace(/,/g, '')) : f.value,
      reference_id: byLabel.get(f.reference.replace(/[[\]]/g, '').trim()) ?? null,
      locator: f.locator || null,
      quote: f.quote || null,
      confidence: f.confidence,
    };
  });
  const sg = parsed.suggestion;
  return {
    model: msg.model,
    usage: (() => {
      const u = usageOf(msg.usage);
      return { input_tokens: u.uncached + u.cache_write + u.cache_read, output_tokens: u.output, cost_usd: costUsd(msg.model || config.ai.model, u) };
    })(),
    result: {
      method: 'ai_extracted',
      fields,
      suggestion: {
        kind: sg.kind === 'unknown' ? null : sg.kind,
        category_code: sg.category_code || null,
        generator_key: sg.generator_key || null,
        name: sg.name || null,
        brand: sg.brand || null,
        rationale: sg.rationale,
        generator_params: sg.generator_params,
      } as ExtractionResult['suggestion'],
      notes: [...skipped, ...parsed.notes],
    },
  };
}

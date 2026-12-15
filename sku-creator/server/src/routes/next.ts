// The Next page: what the catalogue should make, fix or look at next (services/next), the calls people make on each
// suggestion, PD's weight on each Townhall theme, the asks the apps report (a search that found nothing), and a
// written brief from Claude on the suggestions as they stand.
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { config } from '../config.js';
import { db, rows } from '../db.js';
import { apiErrorMessage, costUsd, requestOptions, streamFinal, usageOf } from '../services/ai.js';
import { nextUp } from '../services/next/rank.js';
import { HttpError } from '../services/repo.js';
import { actorOf } from '../util.js';

// the apps that report asks run in a browser on another localhost port: let those (and only those) post
const LOCAL = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;
function cors(req: FastifyRequest, reply: FastifyReply) {
  const o = String(req.headers.origin ?? '');
  if (LOCAL.test(o)) reply.header('access-control-allow-origin', o).header('vary', 'origin')
    .header('access-control-allow-methods', 'POST, OPTIONS').header('access-control-allow-headers', 'content-type');
}
const AskBody = z.object({
  app: z.string().regex(/^[a-z0-9][a-z0-9-]{1,30}$/), kind: z.enum(['search', 'request', 'cut']).default('search'),
  text: z.string().trim().min(2).max(200), room: z.string().trim().max(40).nullish(), found: z.number().int().min(0).max(9999).default(0),
});
// a phone number or an e-mail in an ask is dropped, never kept
const PERSONAL = /\b\d{10}\b|\+\d{2}\s?\d{5}|[\w.]+@[\w.]+\.\w+/;

export default async function nextRoutes(app: FastifyInstance) {
  app.get('/api/next', async () => nextUp());

  app.post('/api/next/calls', async (req) => {
    const b = z.object({ opportunity: z.string().min(3).max(120), call: z.enum(['doing', 'not_now', 'done']).nullable(), note: z.string().max(600).nullish() }).parse(req.body);
    if (b.call == null) await db.query(`delete from catalogue_call where opportunity = $1`, [b.opportunity]);
    else await db.query(`insert into catalogue_call (opportunity, call, note, by_name) values ($1, $2, $3, $4)
        on conflict (opportunity) do update set call = excluded.call, note = excluded.note, by_name = excluded.by_name, at = now()`, [b.opportunity, b.call, b.note?.trim() || null, actorOf(req)]);
    return { ok: true };
  });

  app.put('/api/next/themes/:id', async (req) => {
    const id = z.string().regex(/^[a-z0-9][a-z0-9-]{1,40}$/).parse((req.params as { id: string }).id);
    const { weight } = z.object({ weight: z.number().min(0).max(3).nullable() }).parse(req.body);
    if (weight == null) await db.query(`delete from catalogue_theme_weight where theme = $1`, [id]);
    else await db.query(`insert into catalogue_theme_weight (theme, weight, by_name) values ($1, $2, $3)
        on conflict (theme) do update set weight = excluded.weight, by_name = excluded.by_name, at = now()`, [id, weight, actorOf(req)]);
    return { ok: true };
  });

  app.options('/api/next/asks', async (req, reply) => { cors(req, reply); return reply.code(204).send(); });
  app.post('/api/next/asks', async (req, reply) => {
    cors(req, reply);
    const b = AskBody.parse(req.body);
    if (PERSONAL.test(b.text)) return { ok: false, reason: 'looks personal: not kept' };
    // the same ask from the same app within a minute is one ask (a search box reports as it is typed)
    const dup = await rows(`select 1 from catalogue_ask where app = $1 and lower(text) = lower($2) and at > now() - interval '1 minute'`, [b.app, b.text]);
    if (!dup.length) await db.query(`insert into catalogue_ask (app, kind, text, room, found) values ($1, $2, $3, $4, $5)`, [b.app, b.kind, b.text, b.room ?? null, b.found]);
    return { ok: true, duplicate: dup.length > 0 };
  });
  app.get('/api/next/asks', async () => rows(`select id, app, kind, text, room, found, at from catalogue_ask order by at desc limit 200`));
  // an ask that was a test, or noise, taken out
  app.delete('/api/next/asks/:id', async (req) => {
    const id = z.coerce.number().int().positive().parse((req.params as { id: string }).id);
    await db.query(`delete from catalogue_ask where id = $1`, [id]);
    return { ok: true };
  });

  // a short written brief on the suggestions as they stand, from Claude, grounded in them only
  app.post('/api/next/brief', async () => {
    if (!config.ai.enabled) throw new HttpError(400, `Claude is off: ${config.ai.reason}`);
    const n = await nextUp();
    const top = n.opportunities.filter((o) => o.call?.call !== 'done' && o.call?.call !== 'not_now').slice(0, 14).map((o) => ({
      id: o.id, tier: o.tier, basis: o.basis, title: o.title, summary: o.summary, stake_inr: o.stake_inr,
      themes: o.themes.map((t) => `${t.title} (weight ${t.weight})`), evidence: o.evidence.map((e) => `${e.text} [${e.basis}: ${e.source}]`),
      items: o.items.slice(0, 5).map((i) => `${i.label}${i.detail ? ` (${i.detail})` : ''}${i.value ? ` ₹${Math.round(i.value).toLocaleString('en-IN')}` : ''}`),
      call: o.call ? `${o.call.call} by ${o.call.by_name}` : null,
    }));
    if (config.ai.fake) return { text: `Test model: ${top.length} suggestions. Start with ${top[0]?.title ?? 'nothing'}.`, model: 'test', cost_usd: 0 };
    const system = `You write a short brief for the head of HomeLane's catalogue team on what the catalogue should build or fix next.
Use only the suggestions given, as JSON. Plain, direct English for a busy reader; no em or en dashes; Indian rupee amounts as ₹ with L for lakh.
Say how far to trust each point: "real" is HomeLane's own quotes, module library and Townhall decks; "estimate" is SKU Creator's own costing;
"test" is prototype test journeys and must never be presented as customer evidence. Never invent a number.
Shape: a one-line headline; then three to five numbered moves, each one or two sentences with its ₹ where given and its suggestion id in brackets;
then one line on what data would sharpen this. Under 230 words.`;
    try {
      const msg = await streamFinal({
        model: config.ai.model, max_tokens: 1200, system,
        messages: [{ role: 'user', content: JSON.stringify({ at: n.at, suggestions: top }) }],
        ...requestOptions(config.ai.model, 'low'),
      });
      const text = msg.content.filter((c) => c.type === 'text').map((c) => (c as { text: string }).text).join('\n').trim();
      return { text, model: msg.model, cost_usd: Math.round(costUsd(msg.model, usageOf(msg.usage)) * 10000) / 10000 };
    } catch (err) {
      throw new HttpError(502, apiErrorMessage(err, 'the brief') ?? (err as Error).message);
    }
  });
}

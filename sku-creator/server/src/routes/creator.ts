import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { runTurn, type TurnEvent } from '../services/creator/agent.js';
import { attach, chatView, createSession, deletePlan, deleteSession, getSession, listAllSessions, listSessions, setCurrentSku } from '../services/creator/session.js';
import { HttpError } from '../services/repo.js';
import { mimeFor, storeBuffer } from '../services/storage.js';
import { actorOf } from '../util.js';

export default async function creatorRoutes(app: FastifyInstance) {
  app.post('/api/creator/sessions', async (req) => {
    const { sku_id } = z.object({ sku_id: z.string().uuid().nullish() }).parse(req.body ?? {});
    const s = await createSession(actorOf(req), sku_id);
    return chatView(s.id);
  });

  // with ?sku_id: chats for one SKU; without: the chat log, newest first
  app.get('/api/creator/sessions', async (req) => {
    const { sku_id } = z.object({ sku_id: z.string().uuid().optional() }).parse(req.query);
    return sku_id ? listSessions(sku_id) : listAllSessions();
  });

  app.get('/api/creator/sessions/:id', async (req) => chatView((req.params as { id: string }).id));

  // deleting a chat that didn't work out: what goes with it (ask first), then delete
  app.get('/api/creator/sessions/:id/delete-plan', async (req) => deletePlan((req.params as { id: string }).id));
  app.delete('/api/creator/sessions/:id', async (req) => deleteSession((req.params as { id: string }).id));

  // which of the chat's SKUs Claude works on next
  app.post('/api/creator/sessions/:id/current', async (req) => {
    const { id } = req.params as { id: string };
    const { sku_id } = z.object({ sku_id: z.string().uuid() }).parse(req.body ?? {});
    await setCurrentSku(id, sku_id);
    return chatView(id);
  });

  app.post('/api/creator/sessions/:id/attachments', async (req) => {
    const { id } = req.params as { id: string };
    await getSession(id);
    const file = await req.file();
    if (!file) throw new HttpError(400, 'No file');
    const buf = await file.toBuffer();
    const mime = file.mimetype && file.mimetype !== 'application/octet-stream' ? file.mimetype : mimeFor(file.filename);
    if (mime.startsWith('image/') && buf.length > 5 * 1024 * 1024) throw new HttpError(400, 'Images must be under 5 MB. The page shrinks large photos; this one is still too big.');
    if (mime === 'application/pdf' && buf.length > 20 * 1024 * 1024) throw new HttpError(400, 'PDFs must be under 20 MB.');
    const asset = await storeBuffer(buf, file.filename, mime);
    await attach(id, asset, actorOf(req));
    return chatView(id);
  });

  // One turn, streamed as newline-delimited JSON events, ending with the new chat view.
  app.post('/api/creator/sessions/:id/turn', async (req, reply) => {
    const { id } = req.params as { id: string };
    const body = z.object({ text: z.string().max(8000).default(''), attachment_ids: z.array(z.string().uuid()).max(20).default([]) }).parse(req.body ?? {});
    await getSession(id);
    reply.hijack();
    const res = reply.raw;
    res.writeHead(200, { 'content-type': 'application/x-ndjson; charset=utf-8', 'cache-control': 'no-cache', 'x-accel-buffering': 'no' });
    const send = (e: TurnEvent | { type: 'done'; view: unknown }) => { if (!res.destroyed) res.write(`${JSON.stringify(e)}\n`); };
    try {
      await runTurn(id, body, actorOf(req), send);
    } catch (err) {
      send({ type: 'error', message: err instanceof HttpError ? err.message : 'Something went wrong on the server.' });
      if (!(err instanceof HttpError)) req.log.error(err);
    }
    send({ type: 'done', view: await chatView(id).catch(() => null) });
    res.end();
  });
}

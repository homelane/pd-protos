// Customers, their quotes, and quote upload.
import { quoteHeader } from './present.js';

export function registerQuoteRoutes(app, { source }) {
  app.get('/api/customers', async (req) => ({ customers: source.searchCustomers(req.query.q) }));
  app.get('/api/customers/:customerId', async (req, reply) => {
    const c = source.getCustomer(req.params.customerId);
    if (!c) return reply.code(404).send({ error: `No customer with ID ${req.params.customerId}` });
    return c;
  });
  app.get('/api/quotes/:quoteUuid', async (req, reply) => {
    const q = source.getQuote(req.params.quoteUuid);
    if (!q) return reply.code(404).send({ error: 'Quote not found' });
    return q;
  });

  app.post('/api/quotes/upload', async (req, reply) => {
    const file = await req.file();
    if (!file) return reply.code(400).send({ error: 'Attach a quotation PDF' });
    const buf = await file.toBuffer();
    if (buf.subarray(0, 5).toString() !== '%PDF-') return reply.code(400).send({ error: 'That file is not a PDF' });
    try {
      const q = await source.addUpload(buf, file.filename);
      return { quote: quoteHeader(q), customer: source.getCustomer(q.customerId) };
    } catch (err) {
      req.log.warn(err, 'upload parse failed');
      return reply.code(422).send({ error: err.message || 'Could not read this quotation' });
    }
  });
}

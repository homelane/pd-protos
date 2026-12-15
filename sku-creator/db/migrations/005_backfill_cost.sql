-- Runs recorded before cost_usd existed: price them from their stored token
-- counts at list price. Runs from before cache tokens were counted undercount
-- their input, so the backfilled cost is a floor, and says so.
update agent_run r
   set cost_usd = round(((
         coalesce((r.output->>'uncached_input_tokens')::numeric, r.input_tokens, 0) * p.input
       + coalesce((r.output->>'cache_write_tokens')::numeric, 0) * p.cache_write
       + coalesce((r.output->>'cache_read_tokens')::numeric, 0) * p.cache_read
       + coalesce(r.output_tokens, 0) * p.output) / 1000000)::numeric, 4),
       output = coalesce(r.output, '{}'::jsonb) || jsonb_build_object('cost_note', 'Backfilled from stored token counts; may be below the real cost')
  from (values ('claude-opus-5-5', 4.0, 20.0, 5.0, 0.2),
               ('claude-sonnet-5-5', 2.0, 10.0, 2.5, 0.2),
               ('claude-haiku-4-5', 1.0, 5.0, 1.25, 0.1)) as p(model, input, output, cache_write, cache_read)
 where r.cost_usd is null and r.model like p.model || '%'
   and (r.input_tokens is not null or r.output_tokens is not null);

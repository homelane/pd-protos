-- AICore 014: every conversation and the customer's episodic memory, as Homebook holds them (16 Oct 2026). Homebook's
-- events are already in ledger_event; these views read the conversations (recorded sessions and calls, chat messages,
-- what the team told the customer) and the remembered episodes (memory.episode) out of them.

create view v_conversation as
select e.id, e.customer_code, e.home_id, e.at, 'recorded' as kind, e.data->>'kind' as about, e.data->>'mode' as channel,
  (e.data->>'durationMin')::int as minutes, e.data->'participants' as participants, e.data->>'excerpt' as text, e.data->>'mood' as mood
from ledger_event e where e.type = 'meeting.transcribed'
union all
select e.id, e.customer_code, e.home_id, e.at, 'message', coalesce(e.data->>'about', e.data->>'speakerRole'), e.data->>'channel',
  null, jsonb_build_array(e.data->>'speakerRole'), e.data->>'text', e.data->>'mood'
from ledger_event e where e.type = 'message'
union all
select e.id, e.customer_code, e.home_id, e.at, 'told', e.data->>'milestone', e.data->>'channel', null, null, e.data->>'note', null
from ledger_event e where e.type = 'customer.notified';
comment on view v_conversation is 'Every conversation with a customer, in time order when sorted by at: recorded sessions and calls (kind recorded: about is the meeting kind, channel the mode), chat messages in the HomeLane app or WhatsApp (kind message: about is the thread topic or who spoke, channel whatsapp or customer_page; participants holds the speaker role, assistant for the HomeLane bot), and milestones the team told the customer about (kind told).';

create view v_memory_episode as
select e.id, e.customer_code, e.home_id, (e.data->>'at')::timestamptz as happened_at, e.data->>'channel' as channel, e.data->>'title' as title,
  e.data->>'summary' as summary, e.data->>'mood' as mood, e.data->'with' as with_people, e.data->'customerSaid' as customer_said,
  e.data->'wants' as wants, e.data->'worries' as worries, e.data->'decided' as decided, e.data->'promises' as promises,
  e.data->'aboutPeople' as about_people, e.data->'facts' as facts, e.data->'source'->>'eid' as source_event
from ledger_event e where e.type = 'memory.episode';
comment on view v_memory_episode is 'The customer''s episodic memory: one remembered episode per conversation (when it happened, channel, who was there, a summary, what the customer said, wanted and feared, what was decided, each promise with byRole, name, what, by, kept, the people they spoke about with tone praise, neutral or complaint, their mood, and lasting facts). source_event is the conversation it remembers (v_conversation.id).';

create view v_promise as
select m.customer_code, m.happened_at, m.title as episode, p->>'byRole' as by_role, p->>'name' as by_name, p->>'what' as what,
  p->>'by' as due, (p->>'kept')::boolean as kept, p->>'keptNote' as kept_note
from v_memory_episode m, jsonb_array_elements(coalesce(m.promises, '[]'::jsonb)) p;
comment on view v_promise is 'Every promise the team made a customer, from the episodic memory: who (by_role, by_name), what, by when (due), and whether it was kept (null: not known yet). The base of the performance cards.';

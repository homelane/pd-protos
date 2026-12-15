import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useApp } from '../app';
import { DraftPanel } from '../components/DraftPanel';
import { NewSkuDialog } from '../components/NewSkuDialog';
import { NewPresetButton } from '../components/NewPresetButton';
import { creatorApi, type ChatAction, type ChatListItem, type ChatMessage, type ChatView, type SkuStatus, type TurnEvent } from '../lib/api';
import { useMeta } from '../lib/meta';

// What Create can do, as asks to try (PD, 18 Oct 2026: "showcase its capabilities ... modular construction, as well as
// building units like beds and sofa and more"). Each was run through Create on a copy of the catalogue and made what its
// line says. A click puts the ask in the box to read, change and send; nothing runs until it is sent.
interface Ask { name: string; shows: string; ask: string; needs?: string }
const SHOWCASE: { group: string; note: string; asks: Ask[] }[] = [
  { group: 'Use what is live', note: 'Each unit in the library is made to measure inside a range. Ask for one that is already live, at another size, and Create makes nothing: it points you to the live unit.', asks: [
    { name: 'Kitchen base in three widths', shows: 'Already live and made to measure: points you to it instead of making three',
      ask: 'Kitchen base unit, 800 wide, drawer over shutters, handleless. Then make the same unit in 600 and 900 wide.' },
    { name: 'A TV console, 900 wide', shows: 'A 3-drawer base with its own top is live from 400 to 900',
      ask: 'I need a 3-drawer base unit, 900 wide, as a TV console with its own top.' },
    { name: 'A taller wall unit', shows: 'Height and width checked against the live unit, both inside its range',
      ask: 'I need a 2-shutter wall cabinet, 900 wide and 650 high.' },
  ] },
  { group: 'Modular units and combinations', note: 'From the module library and live SKUs. Units are closed: a side panel each end, a top, fronts over the opening. Sizes, prices and fits come from the parts.', asks: [
    { name: 'Wardrobe with a loft', shows: 'A preset of live SKUs; a closed loft box, made if none is live',
      ask: 'Make a hinged wardrobe, 1800 wide, with a loft over it, as one unit. Closed units only: side panels and tops, nothing open from the side.' },
    { name: 'Study corner', shows: 'Two live SKUs side by side, checked for overlaps',
      ask: 'Make a study corner for a bedroom: a hinged wardrobe 1800 wide with a study table beside it. Closed units only.' },
    { name: 'TV wall with the TV', shows: 'A closed cabinet, panel and TV as one priced unit',
      ask: 'Make a living-room TV wall: a 1800 wide Fusion suspended 3-drawer cabinet with a Salvis wall panel over it and a 55-inch Neo QLED TV on the panel. Use closed units: drawer fronts shut, side panels and a top, nothing open from the side.' },
    { name: 'Oven fit check', shows: "Checks the oven against the opening's real size",
      ask: 'Make a tall unit with the Glen built-in oven inside it, and tell me if it fits.' },
  ] },
  { group: 'Beds, sofas and more', note: 'From a store page, a photo or your own words. Every size and price is cited to its source.', asks: [
    { name: 'Bed from a store page', shows: 'Sizes, colours and prices read from the page, then compared with its photos',
      ask: 'Add this bed in every size the page offers, one SKU per size: https://www.homelanestore.com/ape-bed-fully-upholstered-without-storage-fur-0102-000150' },
    { name: 'Sofa from a store page', shows: "Built from parts to the page's size, then checked against its photo",
      ask: 'Add this sofa so designs can use it: https://www.homelanestore.com/amara-half-leather-sofa-with-electric-recliner-fur-0101-000233' },
    { name: 'Sofa from your words', shows: 'Only what you say; it asks for what is missing',
      ask: 'This is a 3-seater sofa with rolled arms, 2100 x 900 x 820 mm. MRP ₹98,000.' },
    { name: 'Ceiling fan from a store page', shows: 'Sweep, blades and price from the page; hangs from the ceiling',
      ask: 'Add this ceiling fan so designs can hang it: https://www.homelanestore.com/kuhl-meridian-m3-3-blade-1200-mm-ceiling-fan-app-0008-000096' },
    { name: 'Central false ceiling', shows: "Made to the room's size, priced from your rates",
      ask: 'Make a central false ceiling for a living room: a gypsum raft with a cove light round it and downlights. Rates: ₹100 a sq ft and ₹150 a running foot of cove (example figures).' },
    { name: 'Concept from a photo', shows: 'Look from the photo; size estimated and flagged for the checker', needs: 'Attach a photo first',
      ask: 'This is a photo of something HomeLane does not make yet. Make it as a concept so designs can show it, and estimate its size from the photo.' },
  ] },
];

interface Live { sid: string; status: string; progress: string[]; actions: ChatAction[]; text: string }

// Per-viewer conveniences: the chat to reopen, and unsent text per chat.
const LAST = 'sku-creator.lastChat';
const draftKey = (id: string) => `sku-creator.draft.${id}`;
const store = {
  get: (k: string) => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* private mode */ } },
  del: (k: string) => { try { localStorage.removeItem(k); } catch { /* private mode */ } },
};

function ago(iso: string) {
  const m = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (m < 1) return 'just now';
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h ago`;
  return new Date(iso).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
}
const k = (n: number) => (n >= 1000 ? `${(n / 1000).toFixed(n >= 10000 ? 0 : 1)}k` : String(n));
/** List-price USD; small amounts stay visible */
const usd = (n: number) => (n > 0 && n < 0.01 ? '<$0.01' : `$${n.toFixed(2)}`);

/** Large photos are shrunk before upload: under Claude's image limits, and cheaper to send every turn. */
async function prepare(file: File): Promise<File> {
  if (/heic|heif/i.test(file.type) || /\.hei[cf]$/i.test(file.name)) throw new Error(`${file.name}: HEIC photos aren't supported. Export as JPEG first.`);
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) return file;
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, 2000 / Math.max(bmp.width, bmp.height));
  if (scale === 1 && file.size < 4_000_000) { bmp.close(); return file; }
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bmp.width * scale);
  canvas.height = Math.round(bmp.height * scale);
  canvas.getContext('2d')!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  bmp.close();
  const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/jpeg', 0.88));
  if (!blob) return file;
  return new File([blob], file.name.replace(/\.\w+$/, '') + '.jpg', { type: 'image/jpeg' });
}

/** Made by rules from the saved draft, not by the model: where each value came from. */
function StatusCard({ s }: { s: SkuStatus }) {
  const line = (label: string, xs: string[], cls = '') => xs.length > 0 && (
    <div className={`st-line ${cls}`}><span className="st-label">{label}</span><span>{xs.join(' · ')}</span></div>
  );
  return (
    <div className="status-card">
      <div className="st-head"><span className="mono">{s.code}</span> {s.name}</div>
      {line('From files', s.from_files)}
      {line('From you', s.from_you)}
      {line('Template defaults, not from a source', s.defaults, 'warn')}
      {(s.checked ?? 0) > 0 && <div className="st-line ok"><span className="st-label">Checked</span><span>{s.checked} value{s.checked === 1 ? '' : 's'} found stated in {s.checked === 1 ? 'its source' : 'their sources'}: nothing to confirm</span></div>}
      {line('Estimated from the photo', (s.estimated ?? []).map((x) => `${x} (the Category checker confirms it)`), 'warn')}
      {s.to_confirm > 0 && <div className="st-line warn"><span className="st-label">Not checked</span><span>{s.to_confirm} value{s.to_confirm === 1 ? '' : 's'} read from a photo or drawing: the Category checker sees {s.to_confirm === 1 ? 'it' : 'them'}</span></div>}
      {line('To fix before review', s.to_fix, 'bad')}
      {!s.to_fix.length && <div className="st-line ok"><span className="st-label">Checklist</span><span>{s.sent ? 'Sent for Category check' : 'Ready for review'}</span></div>}
    </div>
  );
}

function Bubble({ m }: { m: ChatMessage | (Omit<Live, 'sid'> & { role: 'assistant'; live: true }) }) {
  const live = 'live' in m;
  const run = 'run' in m ? m.run : null;
  return (
    <>
      <div className={`bubble ${m.role}`}>
        {'attachments' in m && m.attachments && m.attachments.length > 0 && (
          <div className="bubble-files">
            {m.attachments.map((a) => a.mime_type.startsWith('image/')
              ? <a key={a.storage_key} href={`/files/${a.storage_key}`} target="_blank" rel="noreferrer" title={`${a.label} ${a.file_name}`}><img src={`/files/${a.storage_key}`} alt={a.file_name} /></a>
              : <a key={a.storage_key} className="file-chip" href={`/files/${a.storage_key}`} target="_blank" rel="noreferrer">{a.label} · {a.file_name}</a>)}
          </div>
        )}
        {m.role === 'assistant' && (m.progress?.length ?? 0) > 0 && (
          <div className="progress-lines">{m.progress!.map((p, i) => <div key={i}>{p}</div>)}</div>
        )}
        {m.role === 'assistant' && (m.actions?.length ?? 0) > 0 && (
          <div className="actions">
            {m.actions!.map((a, i) => (
              <div key={i}>
                <div className={`act ${a.ok ? 'ok' : 'bad'}`}><span className="mark">{a.ok ? '✓' : '!'}</span>{a.summary}</div>
                {a.reuse && (
                  <Link className="reuse-card" to={`/sku/${a.reuse.sku_id}`}>
                    <span className="reuse-tag">Already live: use this</span>
                    <b>{a.reuse.code}</b>
                    <span className="reuse-name">{a.reuse.name}</span>
                    <span className="reuse-fit">Made to measure {a.reuse.range}.{a.reuse.at ? ` You asked for ${a.reuse.at}: inside its range.` : ''}</span>
                    <span className="reuse-go">Open it</span>
                  </Link>
                )}
                {a.image && (
                  <a href={a.image} target="_blank" rel="noreferrer" title={a.name === 'look_at_model' ? 'What Claude saw of its model' : 'A photo Claude read'}>
                    <img className={a.name === 'look_at_model' ? 'act-look' : 'act-thumb'} src={a.image} alt={a.summary} loading="lazy" />
                  </a>
                )}
              </div>
            ))}
          </div>
        )}
        {'rules' in m && m.rules && <div className="rules-badge" title="Applied by the rules engine without calling a model">Rules · no AI</div>}
        {m.text && <div className="bubble-text">{m.text.split(/\n{2,}/).map((p, i) => <p key={i}>{p}</p>)}</div>}
        {!live && Array.isArray((m as ChatMessage).status) && (m as ChatMessage).status!.length > 0 && (
          <div className="status-cards">{(m as ChatMessage).status!.map((s) => <StatusCard key={s.code} s={s} />)}</div>
        )}
        {live && <div className="typing">{(m as { status: string }).status || 'Working'}<span className="dots"><i /><i /><i /></span></div>}
      </div>
      {run && run.status !== 'running' && run.model === 'rules' && <div className="turn-meta">Rules · no AI · $0.00</div>}
      {run && run.status !== 'running' && run.model !== 'rules' && (run.input_tokens ?? 0) + (run.output_tokens ?? 0) > 0 && (
        <div className="turn-meta" title={`${run.model ?? ''}: tokens sent (including cached) / tokens written, cost at list price`}>
          {k(run.input_tokens ?? 0)} in · {k(run.output_tokens ?? 0)} out{run.cost_usd != null ? ` · ${usd(run.cost_usd)}` : ''}
        </div>
      )}
      {run?.status === 'failed' && (
        <div className="turn-failed">
          {/limit/i.test(run.error ?? '') ? `${run.error}. Nothing after that point ran.` : `This turn didn't finish: ${run.error ?? 'unknown error'}. Send your message again to retry.`}
        </div>
      )}
    </>
  );
}

function ChatRail({ list, current, onNew, onDelete }: { list: ChatListItem[]; current?: string; onNew: () => void; onDelete: (c: ChatListItem) => void }) {
  const nav = useNavigate();
  return (
    <aside className="card chat-rail" aria-label="Chat history">
      <div className="rail-head">
        <h2>Chats</h2>
        <button className="btn small" onClick={onNew}>New chat</button>
      </div>
      {list.length === 0 && <p className="small muted" style={{ padding: '0 12px' }}>No chats yet. Everything you start here is kept until you delete it.</p>}
      <div className="rail-list">
        {list.map((c) => (
          <div key={c.id} className="rail-row">
          {!c.running && <button className="rail-del" title="Delete this chat" aria-label={`Delete chat ${c.title ?? ''}`} onClick={() => onDelete(c)}>Delete</button>}
          <button className={`rail-item ${c.id === current ? 'on' : ''}`} onClick={() => nav(`/create/${c.id}`)}>
            <span className="rail-title">
              {c.running && <span className="live-dot" title="Claude is working" />}
              {c.sku_codes.length > 1 ? c.title ?? c.sku_name : c.sku_name ?? c.title ?? 'Untitled chat'}
            </span>
            <span className="rail-meta">
              {c.sku_codes.length ? (
                <>
                  {c.sku_codes.slice(0, 2).map((code) => <span key={code} className="badge state-published">{code}</span>)}
                  {c.sku_codes.length > 2 && <span className="muted">+{c.sku_codes.length - 2} more</span>}
                </>
              ) : <span className="muted">No SKU yet</span>}
              <span>{c.actor}</span><span>{ago(c.updated_at)}</span>
            </span>
            <span className="rail-meta">
              <span>{c.prompts} message{c.prompts === 1 ? '' : 's'}</span>
              {c.files > 0 && <span>{c.files} file{c.files === 1 ? '' : 's'}</span>}
              {c.input_tokens + c.output_tokens > 0 && <span title={`${k(c.input_tokens)} input / ${k(c.output_tokens)} output tokens`}>{k(c.input_tokens + c.output_tokens)} tokens · {usd(c.cost_usd)}</span>}
              {!c.running && c.last_status === 'failed' && <span className="error-text">last turn failed</span>}
            </span>
          </button>
          </div>
        ))}
      </div>
    </aside>
  );
}

export function Chat() {
  const { id } = useParams<{ id: string }>();
  const [search] = useSearchParams();
  const skuParam = search.get('sku');
  const wantNew = search.has('new');
  const nav = useNavigate();
  const meta = useMeta();
  const { notify } = useApp();
  const [view, setView] = useState<ChatView | null>(null);
  const [list, setList] = useState<ChatListItem[]>([]);
  const [text, setText] = useState('');
  const [uploading, setUploading] = useState<string[]>([]);
  const [live, setLive] = useState<Live | null>(null);
  const [over, setOver] = useState(false);
  const [showRail, setShowRail] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [switching, setSwitching] = useState(false);
  const thread = useRef<HTMLDivElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const creating = useRef<Promise<string> | null>(null);
  const mounted = useRef(true);
  const currentId = useRef<string | undefined>(id);
  currentId.current = id;
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);

  // /create with no chat named: reopen the last one, unless a new chat was asked for
  useEffect(() => {
    if (id || wantNew || skuParam) return;
    const last = store.get(LAST);
    if (last) creatorApi.get(last).then((v) => mounted.current && nav(`/create/${v.session.id}`, { replace: true })).catch(() => store.del(LAST));
  }, [id, wantNew, skuParam, nav]);

  // load the chat, and bring back unsent text
  useEffect(() => {
    creating.current = null;
    if (!id) { setView(null); setText(''); return; }
    store.set(LAST, id);
    setText(store.get(draftKey(id)) ?? '');
    if (view?.session.id === id) return;
    creatorApi.get(id).then((v) => { if (mounted.current && currentId.current === id) setView(v); })
      .catch((e) => { notify(e.message, 'error'); store.del(LAST); });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  useEffect(() => { if (id) { if (text) store.set(draftKey(id), text); else store.del(draftKey(id)); } }, [text, id]);

  // /create/<chat>?sku=<id>, from the editor: work on that SKU
  useEffect(() => {
    if (!id || !skuParam || !view || view.session.id !== id || view.running) return;
    if (view.session.sku_id !== skuParam && view.skus.some((x) => x.id === skuParam)) {
      creatorApi.setCurrent(id, skuParam).then((v) => { if (mounted.current && currentId.current === id) setView(v); }).catch(() => undefined);
    }
    nav(`/create/${id}`, { replace: true });
  }, [id, skuParam, view, nav]);

  // a turn still running on the server (started here, or before you left): follow it
  const following = !!view?.running && live?.sid !== id;
  useEffect(() => {
    if (!id || !following) return;
    const t = setInterval(async () => {
      const v = await creatorApi.get(id).catch(() => null);
      if (v && mounted.current && currentId.current === id) setView(v);
    }, 2000);
    return () => clearInterval(t);
  }, [id, following]);

  // the chat log beside the thread
  const refreshList = useCallback(() => { creatorApi.list().then((l) => { if (mounted.current) setList(l); }).catch(() => undefined); }, []);
  useEffect(() => { refreshList(); }, [refreshList, id, view?.messages.length, view?.running, view?.session.sku_id]);
  useEffect(() => {
    if (!list.some((c) => c.running)) return;
    const t = setInterval(refreshList, 4000);
    return () => clearInterval(t);
  }, [list, refreshList]);

  // to the latest message; an empty chat shows its showcase from the top
  useEffect(() => { thread.current?.scrollTo({ top: view?.messages.length || live ? thread.current.scrollHeight : 0, behavior: 'smooth' }); }, [view?.messages.length, live, id]);

  const ensureSession = useCallback(async (): Promise<string> => {
    if (view) return view.session.id;
    creating.current ??= creatorApi.create(skuParam).then((v) => { setView(v); nav(`/create/${v.session.id}`, { replace: true }); return v.session.id; });
    return creating.current;
  }, [view, skuParam, nav]);

  const addFiles = async (files: FileList | File[]) => {
    const picked = Array.from(files);
    if (!picked.length) return;
    setUploading((u) => [...u, ...picked.map((f) => f.name)]);
    try {
      const sid = await ensureSession();
      for (const f of picked) {
        try { const v = await creatorApi.attach(sid, await prepare(f)); if (mounted.current && currentId.current === sid) setView(v); }
        catch (e) { notify((e as Error).message, 'error'); }
        finally { setUploading((u) => u.filter((n) => n !== f.name)); }
      }
    } catch (e) { notify((e as Error).message, 'error'); setUploading([]); }
  };

  const send = async () => {
    if (live || view?.running || (!text.trim() && !view?.pending.length)) return;
    const message = text;
    setText('');
    let sid = '';
    try {
      sid = await ensureSession();
      store.del(draftKey(sid));
      const current = view ?? (await creatorApi.get(sid));
      const pending = current.pending;
      setView({ ...current, pending: [], running: true, messages: [...current.messages, { id: -Date.now(), role: 'user', text: message.trim(), created_at: new Date().toISOString(), attachments: pending.map((a) => ({ label: a.label, file_name: a.file_name, mime_type: a.mime_type, storage_key: a.storage_key })) }] });
      setLive({ sid, status: 'Sending', progress: [], actions: [], text: '' });
      const here = () => mounted.current && currentId.current === sid;
      const onEvent = (e: TurnEvent) => {
        if (!here()) return;
        if (e.type === 'status') setLive((l) => l && { ...l, status: e.text });
        else if (e.type === 'progress') setLive((l) => l && { ...l, progress: [...l.progress, e.text], status: 'Working' });
        else if (e.type === 'action') setLive((l) => l && { ...l, actions: [...l.actions, e.action], status: 'Working' });
        else if (e.type === 'text') setLive((l) => l && { ...l, text: l.text ? `${l.text}\n\n${e.text}` : e.text });
        else if (e.type === 'error') notify(e.message, 'error');
      };
      const final = await creatorApi.turn(sid, { text: message, attachment_ids: pending.map((a) => a.asset_id) }, onEvent);
      if (final && here()) setView(final);
    } catch (e) {
      // the turn may still be running on the server (e.g. the connection dropped): reload rather than guess
      if (mounted.current) {
        notify((e as Error).message, 'error');
        if (sid && currentId.current === sid) creatorApi.get(sid).then(setView).catch(() => setText(message));
      }
    } finally {
      if (mounted.current) setLive((l) => (l?.sid === sid ? null : l));
      refreshList();
    }
  };

  const busy = !!live && live.sid === id;
  const spent = view?.usage.cost_usd ?? 0;
  const limit = view?.budget.limit_usd ?? meta.ai.chat_budget_usd;
  const overBudget = !!view && spent >= limit;
  const nearBudget = !!view && !overBudget && spent >= 0.8 * limit;
  // over the limit, rules still apply plain edits, so the composer stays open
  const disabled = busy || following;
  const pick = async (skuId: string) => {
    if (!view || switching || view.session.sku_id === skuId) return;
    setSwitching(true);
    try { const v = await creatorApi.setCurrent(view.session.id, skuId); if (mounted.current && currentId.current === v.session.id) setView(v); }
    catch (e) { notify((e as Error).message, 'error'); }
    finally { if (mounted.current) setSwitching(false); }
  };
  const pending = view?.pending ?? [];
  const newChat = () => { store.del(LAST); setView(null); nav('/create?new=1'); };
  // delete a chat that didn't work out: say first what goes with it (its SKUs that never went live) and what stays
  const STATE_WORD: Record<string, string> = { draft: 'a draft', in_review: 'waiting for Category check' };
  const removeChat = async (cid: string, title: string) => {
    try {
      const plan = await creatorApi.deletePlan(cid);
      const parts = [`Delete the chat "${title}"? Its conversation and files go, and this can't be undone. What it cost stays in the AI usage records.`];
      if (plan.drop.length) parts.push(`Made in it and never live, so they go too:\n${plan.drop.map((d) => `  ${d.code}, ${d.name} (${STATE_WORD[d.state] ?? d.state})`).join('\n')}`);
      if (plan.keep.length) parts.push(`These stay:\n${plan.keep.map((x) => `  ${x.code}: ${x.why}`).join('\n')}`);
      if (!confirm(parts.join('\n\n'))) return;
      const done = await creatorApi.remove(cid);
      notify(`Chat deleted${done.drop.length ? `, with ${done.drop.map((d) => d.code).join(', ')}` : ''}.`);
      if (cid === id) newChat();
      refreshList();
    } catch (e) { notify((e as Error).message, 'error'); }
  };

  return (
    <div className={`chat-layout ${showRail ? 'rail-open' : ''}`}>
      <ChatRail list={list} current={id} onNew={newChat} onDelete={(c) => removeChat(c.id, (c.sku_codes.length > 1 ? c.title ?? c.sku_name : c.sku_name ?? c.title) ?? 'Untitled chat')} />
      <div
        className={`card chat-col ${over ? 'over' : ''}`}
        onDragOver={(e) => { e.preventDefault(); if (!disabled) setOver(true); }}
        onDragLeave={(e) => { if (e.currentTarget === e.target) setOver(false); }}
        onDrop={(e) => { e.preventDefault(); setOver(false); if (!disabled) addFiles(e.dataTransfer.files); }}
      >
        <div className="chat-head">
          <div>
            <h1>{(view && view.skus.length > 1 ? view.session.title : view?.bundle?.sku.name ?? view?.session.title) ?? list.find((c) => c.id === id)?.title ?? 'Create with Claude'}</h1>
            <p className="small muted" style={{ margin: 0 }}>
              {view && view.usage.turns > 0
                ? <>
                    <b className={overBudget ? 'error-text' : nearBudget ? 'warn-text' : ''}>{usd(spent)} of {usd(limit)} limit</b>
                    {` · ${view.usage.turns} turn${view.usage.turns === 1 ? '' : 's'} · ${k(view.usage.input_tokens)} in / ${k(view.usage.output_tokens)} out tokens`}
                    {view.skus.length > 0 && ` · ${view.skus.length} SKU${view.skus.length === 1 ? '' : 's'}`}
                  </>
                : 'Drop photos, drawings or spec sheets and say what the item is. Claude builds the SKU and, when it is done, sends it for Category check. One chat can make several SKUs, one after another.'}
            </p>
            {meta.ai.enabled && (
              <p className="small muted" style={{ margin: 0 }} title={meta.ai.price ? `List price per million tokens: $${meta.ai.price.input} input, $${meta.ai.price.output} output` : undefined}>
                {meta.ai.model_label ?? meta.ai.model}{meta.ai.price ? ` · $${meta.ai.price.input} / $${meta.ai.price.output} per M tokens` : ''} · each chat stops at {usd(limit)}
              </p>
            )}
          </div>
          <span className="row" style={{ gap: 6 }}>
            <button className="btn small ghost" onClick={() => setFormOpen(true)} title="Fill in a form instead of chatting">Use a form</button>
            <button className="btn small ghost" onClick={() => nav('/templates')} title="Start a made-to-measure SKU from the design platform's module templates">From a module template</button>
            <NewPresetButton className="btn small ghost" />
            <button className="btn small ghost rail-toggle" onClick={() => setShowRail((x) => !x)}>{showRail ? 'Hide chats' : 'Chats'}</button>
            {view && <button className="btn small ghost" onClick={newChat}>New chat</button>}
            {view && !view.running && !busy && (
              <button className="btn small ghost danger" title="Delete this chat, and the SKUs made in it that never went live"
                onClick={() => removeChat(view.session.id, (view.skus.length > 1 ? view.session.title : view.bundle?.sku.name ?? view.session.title) ?? 'Untitled chat')}>Delete chat</button>
            )}
          </span>
        </div>
        {!meta.ai.enabled && (
          <div className="readonly-note review" style={{ margin: '0 16px' }}>
            Claude is off. Add <code>ANTHROPIC_API_KEY=...</code> to <code>server/.env</code> and restart <code>npm run dev</code>. Plain edits to a chat's SKUs still work, applied by rules.
          </div>
        )}
        {overBudget && (
          <div className="readonly-note error" style={{ margin: '0 16px' }}>
            This chat has used its {usd(limit)} limit, so Claude won't answer here any more. Plain edits like "width 900" still work: rules apply them without AI. <button className="btn small" onClick={() => newChat()}>Start a new chat</button> or raise <code>SKU_CHAT_BUDGET_USD</code> in <code>server/.env</code>.
          </div>
        )}
        {nearBudget && (
          <div className="readonly-note review" style={{ margin: '0 16px' }}>This chat has used {usd(spent)} of its {usd(limit)} limit. Long chats resend their history every turn, so a new chat is cheaper for the next item.</div>
        )}
        {meta.ai.enabled && meta.ai.model?.startsWith('test-model') && (
          <div className="readonly-note review" style={{ margin: '0 16px' }}>Test mode: a scripted stand-in answers, not Claude. It reads your words only, not your files.</div>
        )}
        <div className="thread" ref={thread}>
          {(!view || view.messages.length === 0) && !busy && (
            <div className="chat-empty has-showcase">
              <h2>What are we adding to the catalogue?</h2>
              <p className="muted">Works for modules, false ceilings, appliances, furniture and finishes, and presets: live SKUs put together as one unit. Say what you know; Claude asks for what's missing and never guesses a size. You can leave this page while Claude works; the chat is kept.</p>
              <div className="showcase">
                {SHOWCASE.map((g) => (
                  <section key={g.group}>
                    <h3>{g.group}</h3>
                    <p className="muted">{g.note}</p>
                    <div className="showcase-grid">
                      {g.asks.map((a) => (
                        <button key={a.name} className="ask" disabled={disabled} title={a.ask} onClick={() => setText(a.ask)}>
                          <b>{a.name}</b>
                          <span>{a.shows}</span>
                          {a.needs && <i>{a.needs}</i>}
                        </button>
                      ))}
                    </div>
                  </section>
                ))}
              </div>
            </div>
          )}
          {view?.messages.map((m) => <Bubble key={m.id} m={m} />)}
          {busy && live && <Bubble m={{ ...live, role: 'assistant', live: true }} />}
          {following && (
            <Bubble m={{ role: 'assistant', live: true, status: 'Claude is still working on this. You can leave; results land here', progress: [], actions: [], text: '' }} />
          )}
        </div>
        <div className="composer">
          {(pending.length > 0 || uploading.length > 0) && (
            <div className="pending">
              {pending.map((a) => (
                <span key={a.asset_id} className="file-chip">
                  {a.mime_type.startsWith('image/') && <img src={`/files/${a.storage_key}`} alt="" />}
                  {a.label} · {a.file_name}
                </span>
              ))}
              {uploading.map((n) => <span key={n} className="file-chip muted">Uploading {n}...</span>)}
            </div>
          )}
          <div className="composer-row">
            <button className="btn ghost small" disabled={disabled} onClick={() => fileInput.current?.click()} aria-label="Attach files">Attach</button>
            <input ref={fileInput} type="file" hidden multiple accept=".pdf,.png,.jpg,.jpeg,.webp,.txt,.md"
              onChange={(e) => { if (e.target.files) addFiles(e.target.files); e.target.value = ''; }} />
            <textarea rows={2} value={text} placeholder={overBudget || !meta.ai.enabled ? 'Plain edits only, applied by rules: "width 900", "price ₹65,000", "bar handle"' : pending.length ? 'Say what this is, and anything you know about it' : view?.skus.length ? 'Change something, or describe the next item' : 'Describe the item, or drop files here'}
              onChange={(e) => setText(e.target.value)}
              onPaste={(e) => { const files = Array.from(e.clipboardData.files); if (files.length) { e.preventDefault(); addFiles(files); } }}
              onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } }} />
            <button className="btn primary" disabled={disabled || uploading.length > 0 || (!text.trim() && !pending.length)} onClick={send}>Send</button>
          </div>
        </div>
      </div>
      <div className="sticky">
        <DraftPanel bundle={view?.bundle ?? null} skus={view?.skus ?? []} onPick={pick} switching={switching || busy || following} />
      </div>
      {formOpen && <NewSkuDialog onClose={() => setFormOpen(false)} />}
    </div>
  );
}

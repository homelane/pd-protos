import { useEffect, useRef, useState } from 'react';
import { at, LOOK, PRICING_LABEL } from '../lib/look';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useApp } from '../app';
import { api, type StorefrontStatus } from '../lib/api';

const when = (s: string | null | undefined) => (s ? new Date(s).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '');

/** The catalogue as a storefront for HomeLane's own teams (storefront/, PD 21 Oct 2026), inside SKU Creator at the same
 *  link (PD, 22 Oct 2026: "It becomes essentially one application overall"). The server serves it at /storefront/
 *  (server/src/routes/storefront.ts). ?code= is the unit whose card is open, so a link opens it; a card's Open in SKU
 *  Creator opens its SKU here without reloading. The bar says what release it was built on, and Rebuild builds it again. */
export function Storefront() {
  const { notify } = useApp();
  const nav = useNavigate();
  const [params, setParams] = useSearchParams();
  const code = params.get('code');
  const frame = useRef<HTMLIFrameElement>(null);
  const [src] = useState(() => at(`/storefront/${code ? `#${encodeURIComponent(code)}` : ''}`));   // the frame keeps its own state after
  const [st, setSt] = useState<StorefrontStatus | null>(null);
  const [polling, setPolling] = useState(false);

  // what it was built on; while a build runs, again every 3 s, and the storefront reloads when it is done
  useEffect(() => {
    let t: ReturnType<typeof setTimeout> | undefined, was = false, live = true;
    if (LOOK) return;   // look only: what it was built on is the release in the top bar; nothing to rebuild
    const tick = () => api.storefront().then((s) => {
      if (!live) return;
      setSt(s);
      if (s.job.running) { was = true; t = setTimeout(tick, 3000); }
      else if (was) { was = false; setPolling(false); frame.current?.contentWindow?.location.reload();
        notify(s.job.ok ? 'The storefront is rebuilt on the live catalogue.' : 'The storefront build stopped: its last lines are under Rebuild.', s.job.ok ? 'info' : 'error'); }
    }).catch(() => { if (live) setSt(null); });
    tick();
    return () => { live = false; clearTimeout(t); };
  }, [polling, notify]);

  // the storefront's own messages: the card it has open, and its links into SKU Creator
  useEffect(() => {
    const on = (e: MessageEvent) => {
      if (e.origin !== window.location.origin || !e.data || typeof e.data !== 'object') return;
      if (e.data.type === 'sku-creator:navigate' && typeof e.data.path === 'string' && e.data.path.startsWith('/') && !LOOK) nav(e.data.path);
      if (e.data.type === 'sku-creator:card') setParams(e.data.code ? { code: String(e.data.code) } : {}, { replace: true });
    };
    window.addEventListener('message', on);
    return () => window.removeEventListener('message', on);
  }, [nav, setParams]);

  // a link to another unit while the storefront is open opens its card there
  useEffect(() => {
    const w = frame.current?.contentWindow; if (!w || !code) return;
    try { if (decodeURIComponent(w.location.hash.slice(1)) !== code) w.location.hash = encodeURIComponent(code); } catch { /* not loaded yet */ }
  }, [code]);

  const rebuild = async () => {
    try { setSt(await api.storefrontBuild(true)); setPolling(true); notify('Building the storefront: the cards first (about 15 s), then the photos of what changed.'); }
    catch (e) { notify((e as Error).message, 'error'); }
  };
  const job = st?.job, b = st?.built;
  return (
    <div className="sf-page">
      <div className="sf-bar">
        <b>Storefront</b>
        <span className="sf-meta">
          {LOOK ? <>Every live SKU as a shop, with its offer price · {PRICING_LABEL}</>
            : !st ? 'Reading what it was built on…'
            : !b ? 'Not built yet.'
            : <>Every live SKU as a shop, with its offer price{b.units != null ? ` · ${b.units.toLocaleString('en-IN')} units` : ''} · built on release {b.release ?? '?'}, {when(b.at)}</>}
          {st?.behind && !job?.running && <span className="sf-behind"> · the catalogue is on release {st.release} now</span>}
        </span>
        <span className="spacer" />
        {LOOK ? null : job?.running
          ? <span className="sf-run"><span className="sf-spin" aria-hidden="true" />{job.step === 'photos' ? 'Taking the photos of what changed…' : 'Building the cards…'}</span>
          : <button className={`btn small ${st?.behind ? 'primary' : ''}`} onClick={() => void rebuild()}
              title={job?.finished ? `Last build ${when(job.finished)}: ${job.ok ? 'done' : 'stopped'}${job.tail.length ? `\n${job.tail.join('\n')}` : ''}` : 'Build it again from the live catalogue: the cards, then the photos of what changed'}>
              {st?.behind ? `Rebuild on release ${st.release}` : 'Rebuild'}</button>}
        <a className="btn small ghost" href={at('/storefront/')} target="_blank" rel="noopener" title="The storefront on its own, in a new tab">Open alone ↗</a>
      </div>
      <iframe ref={frame} className="sf-frame" src={src} title="The catalogue storefront" />
    </div>
  );
}

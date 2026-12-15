// What the assistant shows inside the conversation: a tier, an estimate, a plan,
// a to-do list, payment dates, a booking, or one of our published answers.
import { lazy, Suspense } from 'react';
import { BRAND } from '../../brand';
import { inr, inrRange } from '../../lib/format';
import { ics, parseDate } from '../../lib/schedule';
import { shortDate } from '../../lib/myplan';
import { TIER_NAME, t12, type Card } from './flows';

// three.js and the 3D builder load only when a 3D card is shown.
const Dollhouse = lazy(() => import('./Dollhouse'));

const day = (iso: string) => shortDate(parseDate(iso)!);
const cap = (s: string) => s.replace(/^./, (c) => c.toUpperCase());

function download(name: string, body: string) {
  const url = URL.createObjectURL(new Blob([body], { type: 'text/calendar' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

export default function CardView({ c, path }: { c: Card; path: string }) {
  switch (c.kind) {
    case 'known':
      return <ul className="a-card a-known">{c.items.map((i) => <li key={i}>{i}</li>)}</ul>;

    case 'look':
      return (
        <figure className="a-look">
          <img src={c.img} alt={c.alt} width={800} height={600} loading="lazy" decoding="async" />
          <figcaption>{c.n} of {c.of}</figcaption>
        </figure>
      );

    case 'tier':
      return (
        <div className="a-card">
          <p className="a-eyebrow">The tier that fits</p>
          <p className="a-title">{c.name}: {c.line.toLowerCase()}</p>
          <ul>{c.detail.map((d) => <li key={d}>{d}</li>)}</ul>
          <p className="a-small">For your {c.home}.</p>
          {c.published && <p className="a-small"><b>{c.published}</b></p>}
          <p className="a-small">Not in {BRAND.estimates ? 'the estimate' : 'this range'}, priced once your {BRAND.person} has seen your home: {c.notIncluded.join('; ')}.</p>
        </div>
      );

    case 'estimate': {
      const e = c.data, chosen = e.byTier[e.tier];
      return (
        <div className="a-card">
          <p className="a-eyebrow">Your estimate · {c.home}</p>
          <p className="a-range">{inrRange(chosen.lo, chosen.hi)}</p>
          <p className="a-small">
            For {c.rooms}. {TIER_NAME[e.tier]} tier, including {e.gst}% GST and our design fee. Priced against {e.basis} home{e.basis === 1 ? '' : 's'} of your size that we have designed at this tier. An estimate, not a quote.
          </p>
          <div className="a-tiers" role="list" aria-label="All three tiers for this home">
            {(Object.keys(e.byTier) as (keyof typeof e.byTier)[]).map((t) => (
              <div key={t} role="listitem" data-on={t === e.tier}><b>{TIER_NAME[t]}</b>{inrRange(e.byTier[t].lo, e.byTier[t].hi)}</div>
            ))}
          </div>
          <details>
            <summary>Room by room</summary>
            <ul className="a-rows">{e.split.map((s) => <li key={s.room}><span>{s.room}{s.qty > 1 ? ` × ${s.qty}` : ''}</span><b>{inrRange(s.lo, s.hi)}</b></li>)}</ul>
          </details>
          <details>
            <summary>What you pay, and when</summary>
            <ul className="a-rows">{e.schedule.map((s) => <li key={s.step}><span>{s.step} · {s.share}%</span><b>{inr(s.amount)}</b></li>)}</ul>
            <p className="a-small">From the middle of your range, for the made-to-measure units.</p>
          </details>
          {e.similar.length > 0 && (
            <details>
              <summary>Homes like yours that we have designed</summary>
              {e.similar.map((h) => (
                <figure className="a-home" key={h.id}>
                  <img src={h.image} alt={`Floor plan of a ${h.bhk}BHK designed by ${BRAND.name}`} width={1200} height={860} loading="lazy" decoding="async" />
                  <figcaption>
                    <b>{h.bhk}BHK · {h.sqft.toLocaleString('en-IN')} sq ft · {TIER_NAME[h.tier as keyof typeof TIER_NAME] ?? h.tier}</b>
                    <span>{inr(h.units)} for the made-to-measure units, {inr(h.full)} as designed</span>
                    <span>{h.brief}.</span>
                  </figcaption>
                </figure>
              ))}
            </details>
          )}
        </div>
      );
    }

    case 'plan':
      return (
        <div className="a-card">
          <ol className="a-steps">
            {c.steps.map((s) => (
              <li key={s.id} data-id={s.id}><span className="a-when">{day(s.date)}</span><span><b>{s.label}.</b> <span className="a-small">{s.detail}</span></span></li>
            ))}
          </ol>
          <button type="button" className="a-link" onClick={() => download(`${BRAND.name}-move-in-plan.ics`, ics(c.steps.map((s) => ({ ...s, date: parseDate(s.date)! })), c.studio))}>
            Add these dates to my calendar
          </button>
        </div>
      );

    case 'todo':
      return (
        <div className="a-card">
          <p className="a-small">{c.ready} of {c.asked} ready</p>
          {c.groups.map((g) => (
            <section key={g.label}>
              <p className="a-eyebrow">{g.label}{g.due ? `, by ${day(g.due)}` : ''}</p>
              <ul>{g.items.map((i) => <li key={i.short}><b>{cap(i.short)}.</b> {i.todo}</li>)}</ul>
            </section>
          ))}
          <p className="a-small">Your {BRAND.person} checks the rest at the measurement visit: {c.rest.join(', ')}.</p>
          <p className="a-small">After installation: {c.after.join(' ')}</p>
        </div>
      );

    case 'payments':
      return (
        <div className="a-card">
          <ol className="a-steps">
            {c.rows.map((r) => (
              <li key={r.label}>
                <span className="a-when">{day(r.date)}</span>
                <span><b>{r.label}: {r.amount ? inr(r.amount) : r.share}</b>{r.amount ? <span className="a-small"> ({r.share})</span> : null} <span className="a-small">{r.starts}</span></span>
              </li>
            ))}
          </ol>
          <p className="a-small">{c.note}</p>
          <button type="button" className="a-link" onClick={() => download(`${BRAND.name}-payment-dates.ics`, ics(c.rows.map((r, i) => ({ id: `pay${i + 1}`, date: parseDate(r.date)!, label: `${r.label}: pay ${r.amount ? inr(r.amount) : r.share}`, detail: r.starts })), BRAND.name))}>
            Add payment dates to my calendar
          </button>
        </div>
      );

    case 'visit': {
      const calendar = () => download(`${BRAND.name}-studio-visit.ics`, ics([{ id: 'visit', date: parseDate(c.day)!, label: c.mode === 'studio' ? `Studio visit, ${t12(c.time)}` : `Video design session, ${t12(c.time)}`, detail: 'Bring your floor plan and whoever else is deciding.' }], c.mode === 'studio' ? `${c.studio.name}, ${c.studio.address}` : 'Video call (link on WhatsApp)'));
      return (
        <div className="a-card a-ok">
          <p className="a-eyebrow">{c.mode === 'studio' ? 'Studio visit' : 'Video session'}</p>
          <p className="a-title">{day(c.day)}, {t12(c.time)}</p>
          <p>{c.mode === 'studio' ? `${c.studio.name}, ${c.studio.address}.` : 'The video link comes on WhatsApp.'} Your {BRAND.person} will call from <b>{c.phone}</b> to confirm. Save the number so you know it's us.</p>
          {c.known.length > 0 && <><p className="a-small"><b>Your {BRAND.person} will already know</b></p><ul>{c.known.map((k) => <li key={k}>{k}</li>)}</ul></>}
          <details><summary>What to bring</summary><ul>{c.bring.map((b) => <li key={b}>{b}</li>)}</ul></details>
          <div className="a-actions">
            <button type="button" className="a-link" onClick={calendar}>Add to my calendar</button>
            {c.mode === 'studio' && <a className="a-link" href={c.studio.map} rel="noopener" target="_blank">Directions</a>}
          </div>
        </div>
      );
    }

    case 'dollhouse':
      return (
        <div className="a-card a-card-3d">
          <Suspense fallback={<div className="a-3d"><p className="a-3d-msg">Building your home in 3D…</p></div>}>
            <Dollhouse planId={c.plan} />
          </Suspense>
          <p className="a-small" style={{ margin: '8px 0 0' }}>{c.name}: {c.rooms} rooms, {c.doors} doors and {c.windows} windows, from the plan our {BRAND.person}s traced.</p>
          {c.design && (
            <div className="a-design">
              <p className="a-title">{c.design.title}</p>
              <div className="a-design-imgs">
                {c.design.images.map((i) => (
                  <a key={i.src} href={i.src} target="_blank" rel="noreferrer">
                    <img src={i.src} alt={i.alt} loading="lazy" decoding="async" />
                  </a>
                ))}
              </div>
              <ul className="a-design-looks">
                {c.design.looks.map((l) => (
                  <li key={l}>{l}</li>
                ))}
              </ul>
              <p className="a-small" style={{ margin: 0 }}>
                Laid out on this plan by our {BRAND.person}s{c.design.units ? `, ${c.design.units} units` : ''}. A {c.design.tier} estimate pays for a home like this; your {BRAND.person} makes it yours.
              </p>
            </div>
          )}
        </div>
      );

    case 'answer':
      return (
        <div className="a-card">
          <p className="a-title">{c.q}</p>
          <p>{c.a}</p>
          {c.path && c.path !== path && <a className="a-link" href={c.path}>Read more: {c.title}</a>}
        </div>
      );
  }
}

// The one thing the assistant is asking right now: options to tap, a date, the
// phone and code, or the rooms to price. Never a disabled button: a button only
// shows once it can do something.
import { useEffect, useId, useRef, useState } from 'react';
import { parseDate } from '../../lib/schedule';
import { shortDate } from '../../lib/myplan';
import { stashPlan, type Rooms } from '../islands/api';
import type { Ask } from './flows';
import { BRAND } from '../../brand';

export default function AskView({ ask, onAnswer }: { ask: Ask; onAnswer: (v: any) => void }) {
  switch (ask.kind) {
    case 'chips':
      return <Chips options={ask.options} onAnswer={onAnswer} />;
    case 'date':
      return <DateAsk ask={ask} onAnswer={onAnswer} />;
    case 'phone':
      return <Phone onAnswer={onAnswer} />;
    case 'code':
      return <Code phone={ask.phone} onAnswer={onAnswer} />;
    case 'rooms':
      return <RoomsAsk rooms={ask.rooms} onAnswer={onAnswer} />;
    case 'upload':
      return <Upload ask={ask} onAnswer={onAnswer} />;
  }
}

function Chips({ options, onAnswer }: { options: { id: string; label: string }[]; onAnswer: (v: string) => void }) {
  return (
    <div className="a-chips" role="group" aria-label="Your answer">
      {options.map((o) => <button key={o.id} type="button" className="chip" onClick={() => onAnswer(o.id)}>{o.label}</button>)}
    </div>
  );
}

function DateAsk({ ask, onAnswer }: { ask: Extract<Ask, { kind: 'date' }>; onAnswer: (v: string) => void }) {
  const id = useId();
  const [v, setV] = useState('');
  const ok = parseDate(v) && v >= ask.min;
  return (
    <div>
      <Chips options={ask.options} onAnswer={onAnswer} />
      <form className="a-form a-inline" onSubmit={(e) => { e.preventDefault(); if (ok) onAnswer(v); }}>
        <label htmlFor={id}>{ask.label}</label>
        <input id={id} type="date" min={ask.min} value={v} onChange={(e) => setV(e.target.value)} />
        {ok && <button className="btn btn-primary a-btn">Use {shortDate(parseDate(v)!)}</button>}
      </form>
    </div>
  );
}

function Phone({ onAnswer }: { onAnswer: (v: unknown) => void }) {
  const id = useId();
  const [phone, setPhone] = useState('');
  const [whatsapp, setWhatsapp] = useState(true);
  const [consent, setConsent] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => { ref.current?.focus({ preventScroll: true }); }, []);
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (phone.replace(/\D/g, '').length < 10) return setErr('Enter a 10-digit mobile number.');
    if (!consent) return setErr('Tick the box so we can contact you about your home.');
    onAnswer({ phone, whatsapp, consent });
  };
  return (
    <form className="a-form" onSubmit={submit} noValidate>
      <label htmlFor={`${id}-p`}>Mobile number</label>
      <div className="phone-row">
        <span aria-hidden="true">+91</span>
        <input ref={ref} id={`${id}-p`} type="tel" inputMode="tel" autoComplete="tel-national" placeholder="10-digit mobile" value={phone} onChange={(e) => { setPhone(e.target.value); setErr(null); }} />
      </div>
      <label className="a-check"><input type="checkbox" checked={whatsapp} onChange={(e) => setWhatsapp(e.target.checked)} /> Send me updates on WhatsApp</label>
      <label className="a-check"><input type="checkbox" checked={consent} onChange={(e) => { setConsent(e.target.checked); setErr(null); }} /> {BRAND.name} may call or message me about my home. I have read the privacy policy.</label>
      {err && <p className="a-err" role="alert">{err}</p>}
      <div className="a-actions">
        <button className="btn btn-primary a-btn">Send code</button>
        <button type="button" className="a-link" onClick={() => onAnswer('no')}>Not now</button>
      </div>
    </form>
  );
}

function Code({ phone, onAnswer }: { phone: string; onAnswer: (v: string) => void }) {
  const id = useId();
  const [code, setCode] = useState('');
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => { ref.current?.focus({ preventScroll: true }); }, []);
  const set = (v: string) => {
    const c = v.replace(/\D/g, '').slice(0, 4);
    setCode(c);
    if (c.length === 4) onAnswer(c);
  };
  return (
    <form className="a-form" onSubmit={(e) => { e.preventDefault(); if (code.length === 4) onAnswer(code); }}>
      <label htmlFor={id}>The 4-digit code sent to +91 {phone}</label>
      <input ref={ref} id={id} className="a-code" inputMode="numeric" autoComplete="one-time-code" maxLength={4} value={code} onChange={(e) => set(e.target.value)} />
      <div className="a-actions">
        <button type="button" className="a-link" onClick={() => onAnswer('change')}>Change number</button>
      </div>
    </form>
  );
}

/** A floor plan: fingerprinted here, on the device, to open it in 3D if it is one of the plans our designers have
 *  traced. The file itself goes with the customer's home to their designer once their number is confirmed. */
function Upload({ ask, onAnswer }: { ask: Extract<Ask, { kind: 'upload' }>; onAnswer: (v: unknown) => void }) {
  const id = useId();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  async function pick(file: File) {
    setBusy(true);
    setErr(null);
    try {
      const hash = await crypto.subtle.digest('SHA-256', await file.arrayBuffer());
      const sha = [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, '0')).join('');
      stashPlan(file);
      onAnswer({ sha, name: file.name });
    } catch {
      setErr('That file could not be read. Try a JPG, PNG or PDF.');
      setBusy(false);
    }
  }
  return (
    <div className="a-form">
      <label className="a-upload" htmlFor={id}>
        <input id={id} type="file" accept="image/*,application/pdf" onChange={(e) => { const f = e.target.files?.[0]; if (f) pick(f); }} />
        <b>{busy ? 'Reading your plan…' : 'Upload your floor plan'}</b>
        <span>A photo or PDF from your builder. Once you confirm your number, it goes to your {BRAND.person} with your home.</span>
      </label>
      {err && <p className="a-err" role="alert">{err}</p>}
      <p className="a-small" style={{ margin: 0 }}>Or try one our {BRAND.person}s have traced:</p>
      <div className="a-plans">
        {ask.plans.map((p) => (
          <button type="button" key={p.id} onClick={() => onAnswer(p.id)}>
            <img src={p.img} alt="" width={160} height={110} loading="lazy" decoding="async" />
            <span>{p.name}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

function RoomsAsk({ rooms, onAnswer }: { rooms: Rooms; onAnswer: (v: Rooms) => void }) {
  const [r, setR] = useState<Rooms>(rooms);
  const any = r.kitchen || r.wardrobes > 0 || r.living || r.vanities > 0;
  return (
    <div className="a-form">
      <label className="a-row"><span>Kitchen</span><input type="checkbox" checked={r.kitchen} onChange={(e) => setR({ ...r, kitchen: e.target.checked })} /></label>
      <Stepper label="Bedroom wardrobes" value={r.wardrobes} onChange={(v) => setR({ ...r, wardrobes: v })} />
      <label className="a-row"><span>Living and dining storage</span><input type="checkbox" checked={r.living} onChange={(e) => setR({ ...r, living: e.target.checked })} /></label>
      <Stepper label="Bathroom vanities" value={r.vanities} onChange={(v) => setR({ ...r, vanities: v })} />
      {any && <button type="button" className="btn btn-primary a-btn" onClick={() => onAnswer(r)}>Use these rooms</button>}
    </div>
  );
}

function Stepper({ label, value, onChange }: { label: string; value: number; onChange: (v: number) => void }) {
  return (
    <div className="a-row">
      <span>{label}</span>
      <span className="stepper">
        <button type="button" aria-label={`Fewer ${label.toLowerCase()}`} onClick={() => onChange(Math.max(0, value - 1))}>−</button>
        <output aria-live="polite">{value}</output>
        <button type="button" aria-label={`More ${label.toLowerCase()}`} onClick={() => onChange(Math.min(6, value + 1))}>+</button>
      </span>
    </div>
  );
}

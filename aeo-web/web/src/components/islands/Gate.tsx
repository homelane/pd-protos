import { useId, useState } from 'react';
import { startGate, verifyGate } from './api';
import { markSeen } from '../../lib/profile';
import { track } from '../../lib/track';

// Phone, then a one-time code. Real price values unlock straight after.
export default function Gate({ onUnlocked, intro }: { onUnlocked: () => void; intro?: string }) {
  const id = useId();
  const [phone, setPhone] = useState('');
  const [whatsapp, setWhatsapp] = useState(true);
  const [consent, setConsent] = useState(false);
  const [stage, setStage] = useState<'phone' | 'code'>('phone');
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const r = await startGate(phone, whatsapp, consent);
    setBusy(false);
    if (!r.ok) return setError(r.error ?? 'Something went wrong. Try again.');
    setStage('code');
  }

  async function verify(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const r = await verifyGate(phone, code);
    setBusy(false);
    if (!r.ok) return setError(r.error ?? 'That code did not match.');
    markSeen('phone');
    track('ladder', { level: 4, via: 'phone' });
    onUnlocked();
  }

  if (stage === 'code') {
    return (
      <form onSubmit={verify} noValidate>
        <p className="q">Enter the code we sent to +91 {phone.replace(/\D/g, '').slice(-10)}</p>
        <div className="field">
          <label htmlFor={`${id}-code`}>4-digit code</label>
          <input id={`${id}-code`} inputMode="numeric" autoComplete="one-time-code" maxLength={4} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} />
          {error && <span className="err" role="alert">{error}</span>}
        </div>
        <div className="btn-row">
          <button className="btn btn-primary" disabled={busy || code.length !== 4}>Show my numbers</button>
          <button type="button" className="btn btn-secondary" onClick={() => { setStage('phone'); setCode(''); }}>Change number</button>
        </div>
      </form>
    );
  }

  return (
    <form onSubmit={send} noValidate>
      {intro && <p>{intro}</p>}
      <div className="field">
        <label htmlFor={`${id}-phone`}>Mobile number</label>
        <div className="phone-row">
          <span aria-hidden="true">+91</span>
          <input id={`${id}-phone`} type="tel" inputMode="tel" autoComplete="tel-national" placeholder="10-digit mobile" value={phone} onChange={(e) => setPhone(e.target.value)} aria-describedby={`${id}-help`} />
        </div>
        <span className="help" id={`${id}-help`}>Your numbers show on this screen as soon as you confirm the code. No waiting for a call.</span>
      </div>
      <div className="switch-row">
        <input id={`${id}-wa`} type="checkbox" checked={whatsapp} onChange={(e) => setWhatsapp(e.target.checked)} />
        <label htmlFor={`${id}-wa`}>Send me my estimate on WhatsApp</label>
      </div>
      <div className="check-row">
        <input id={`${id}-consent`} type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
        <label htmlFor={`${id}-consent`}>HomeLane may call or message me about my home. I have read the privacy policy.</label>
      </div>
      {error && <p className="err" role="alert" style={{ color: 'var(--cta)' }}>{error}</p>}
      <button className="btn btn-primary" disabled={busy}>Send code</button>
    </form>
  );
}

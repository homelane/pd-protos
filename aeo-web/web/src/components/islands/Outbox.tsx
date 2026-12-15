import { useEffect, useState } from 'react';
import { forgetGate } from './api';

// Stand-in for the SMS provider: codes sent by the phone gate appear here.
export default function Outbox() {
  const [messages, setMessages] = useState<{ at: string; to: string; code: string }[]>([]);
  const [dummy, setDummy] = useState<string | null>(null);
  const [cleared, setCleared] = useState(false);

  useEffect(() => {
    let alive = true;
    const load = () =>
      fetch('/api/internal/outbox', { cache: 'no-store' })
        .then((r) => r.json())
        .then((j) => { if (alive) { setMessages(j.messages ?? []); setDummy(j.dummy ?? null); } })
        .catch(() => {});
    load();
    const t = setInterval(load, 3000);
    return () => { alive = false; clearInterval(t); };
  }, []);

  return (
    <div className="card">
      <h3>Codes</h3>
      <p>Dummy codes for now (your decision). After "Send code", <b style={{ fontSize: '1.2rem' }}>{dummy ?? '1234'}</b> works for any number. The code generated for each number also shows below.</p>
      {messages.length === 0 ? (
        <p>No codes sent yet.</p>
      ) : (
        <div className="table-wrap">
          <table>
            <thead><tr><th>Sent</th><th>To</th><th>Code</th></tr></thead>
            <tbody>
              {messages.map((m) => (
                <tr key={m.at + m.code}><td>{new Date(m.at).toLocaleTimeString('en-IN')}</td><td>{m.to}</td><td><b style={{ fontSize: '1.2rem' }}>{m.code}</b></td></tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <div className="btn-row" style={{ marginTop: 12 }}>
        <button className="btn btn-secondary" onClick={async () => { await forgetGate(); setCleared(true); }}>Forget my number on this browser</button>
        {cleared && <span className="meta">Done. Prices are locked again in this browser.</span>}
      </div>
    </div>
  );
}

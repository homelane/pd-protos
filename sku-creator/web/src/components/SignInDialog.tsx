import { useState } from 'react';
import { useApp } from '../app';
import { api } from '../lib/api';

/** Sign in with your name and passphrase (sign-in is on once anyone has one; services/auth.ts). */
export function SignInDialog({ onClose }: { onClose: () => void }) {
  const { auth, reloadAuth, notify } = useApp();
  const people = (auth?.people ?? []).filter((p) => p.has_passphrase);
  const [name, setName] = useState(people[0]?.name ?? '');
  const [pass, setPass] = useState('');
  const [busy, setBusy] = useState(false);
  const go = async () => {
    setBusy(true);
    try { await api.signIn(name, pass); await reloadAuth(); onClose(); }
    catch (e) { notify((e as Error).message, 'error'); setPass(''); }
    finally { setBusy(false); }
  };
  return (
    <div className="scrim" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="dialog" role="dialog" aria-modal="true" aria-labelledby="signin-title" style={{ width: 380 }}>
        <div className="dialog-head"><h2 id="signin-title">Sign in</h2><button className="btn small ghost" onClick={onClose}>Close</button></div>
        <form className="dialog-body" onSubmit={(e) => { e.preventDefault(); void go(); }}>
          <p className="small muted" style={{ margin: 0 }}>Changes are recorded as you, and the Category team, the price owners and maker-checker go by who signed in. Without signing in you can look, not change.</p>
          <label>Name <select value={name} onChange={(e) => setName(e.target.value)}>{people.map((p) => <option key={p.name}>{p.name}</option>)}</select></label>
          <label>Passphrase <input type="password" autoComplete="current-password" value={pass} onChange={(e) => setPass(e.target.value)} /></label>
          <button className="btn" disabled={busy || !name || !pass}>Sign in</button>
        </form>
      </div>
    </div>
  );
}

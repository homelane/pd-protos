import { useEffect, useState } from 'react';
import { useApp } from '../app';
import { api, type ApprovalStep } from '../lib/api';

const OWN: [ApprovalStep['own_work'], string][] = [['never', 'Another checker'], ['if_allowed', 'Checkers the team lets'], ['always', 'Any checker']];

/** The Category team: who can approve a version into the live catalogue, or send it back. */
export function TeamDialog({ onClose }: { onClose: () => void }) {
  const { team, setTeam, notify, isChecker, actor, setActor, setMode, auth, reloadAuth } = useApp();
  const [owners, setOwners] = useState<{ name: string; self_approve: boolean }[]>([]);
  const [owner, setOwner] = useState('');
  const [pass, setPass] = useState({ name: '', a: '', b: '' });
  useEffect(() => { api.prices().then((d) => setOwners(d.owners)).catch(() => setOwners([])); }, []);
  const passFor = (n: string) => auth?.people.find((p) => p.name.toLowerCase() === n.toLowerCase())?.has_passphrase;
  const savePass = async () => {
    if (pass.a !== pass.b) { notify('The two passphrases differ.', 'error'); return; }
    try { await api.setPassphrase(pass.name || actor, pass.a); setPass({ name: '', a: '', b: '' }); await reloadAuth(); notify(`Passphrase set for ${pass.name || actor}: sign-in is on.`); }
    catch (e) { notify((e as Error).message, 'error'); }
  };
  const [name, setName] = useState('');
  const [path, setPath] = useState<ApprovalStep[]>([]);
  useEffect(() => { api.approvals().then(setPath).catch(() => setPath([])); }, []);
  const canEdit = team.length === 0 || isChecker();
  const step = (a: string, p: Parameters<typeof api.setApproval>[1]) => api.setApproval(a, p).then(setPath).catch((e) => notify(e.message, 'error'));
  const run = (p: Promise<typeof team>) => p.then(setTeam).catch((e) => notify(e.message, 'error'));

  return (
    <div className="scrim" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="dialog" role="dialog" aria-modal="true" aria-labelledby="team-title" style={{ width: 560 }}>
        <div className="dialog-head">
          <h2 id="team-title">Category team and approval path</h2>
          <button className="btn small ghost" onClick={onClose}>Close</button>
        </div>
        <div className="dialog-body">
          <div className="flow-explain">
            <div><b>Maker</b><span>Anyone. Creates or changes a SKU and sends it for checking.</span></div>
            <div><b>Checker 1: the system</b><span>Runs the checklist: sources, sizes, finishes, price. A version with issues can't be sent.</span></div>
            <div><b>Checker 2: Category</b><span>Someone on this team approves it into the live catalogue or sends it back with a reason. Not the person who made that version, unless the team lets them approve their own work (it is recorded as such).</span></div>
          </div>
          {team.length === 0
            ? <p className="small muted" style={{ margin: 0 }}>No one is on the team yet, so nothing can be approved. Add the first Category checker; after that, only the team can change it.</p>
            : (
              <ul className="team-list">
                {team.map((m) => (
                  <li key={m.name}>
                    <span><b>{m.name}</b>{m.name.toLowerCase() === actor.toLowerCase() && <span className="badge role-checker" style={{ marginLeft: 6 }}>you</span>}</span>
                    <span className="small muted">added by {m.added_by}</span>
                    <label className="small row" style={{ gap: 4, alignItems: 'center' }} title="Lets this checker approve versions they made or changed; each such approval is recorded as their own">
                      <input type="checkbox" checked={!!m.self_approve} disabled={!canEdit} onChange={(e) => run(api.setSelfApprove(m.name, e.target.checked))} />
                      approves own work
                    </label>
                    <button className="btn small" onClick={() => { setActor(m.name); setMode('checker'); onClose(); }}
                      title={`Work as ${m.name} and check: Approve shows on versions waiting for a Category check`}>Check as {m.name}</button>
                    {canEdit && <button className="link-btn danger small" onClick={() => { if (confirm(`Remove ${m.name} from the Category team?`)) run(api.removeChecker(m.name)); }}>Remove</button>}
                  </li>
                ))}
              </ul>
            )}
          {canEdit ? (
            <form className="row" style={{ gap: 8 }} onSubmit={(e) => { e.preventDefault(); if (name.trim().length > 1) run(api.addChecker(name.trim())).then(() => setName('')); }}>
              <input className="grow" value={name} placeholder="Name, as they type it in Working as" onChange={(e) => setName(e.target.value)} aria-label="Name" />
              <button className="btn" disabled={name.trim().length < 2}>Add to the team</button>
            </form>
          ) : <p className="small muted" style={{ margin: 0 }}>Only someone on the Category team can change it.</p>}
          <h3 style={{ margin: '6px 0 0' }}>Approval path</h3>
          <p className="small muted" style={{ margin: 0 }}>Which changes need a Category approval, and who may approve their own work. Set here, for everyone; open for now.</p>
          <table className="tbl approval-path">
            <thead><tr><th>Change</th><th>Needs approval</th><th>Own work approved by</th></tr></thead>
            <tbody>{path.map((s) => (
              <tr key={s.action}>
                <td><b>{s.label}</b>{s.note && <div className="small muted">{s.note}</div>}</td>
                <td><input type="checkbox" checked={s.needs_approval} disabled={!canEdit} onChange={(e) => step(s.action, { needs_approval: e.target.checked })} aria-label={`${s.label}: needs approval`} /></td>
                <td><select value={s.own_work} disabled={!canEdit || !s.needs_approval} onChange={(e) => step(s.action, { own_work: e.target.value as ApprovalStep['own_work'] })}>
                  {OWN.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></td>
              </tr>))}</tbody>
          </table>
          <h3 style={{ margin: '6px 0 0' }}>Price owners</h3>
          <p className="small muted" style={{ margin: 0 }}>They approve price lists (Prices), not SKUs; the Category team approves SKUs, not prices.</p>
          <ul className="team-list">{owners.map((o) => (
            <li key={o.name}><span><b>{o.name}</b></span>{o.self_approve && <span className="small muted">approves own lists</span>}
              {owners.length > 1 && <button className="link-btn danger small" onClick={() => api.priceOwner(o.name, false).then(setOwners).catch((e) => notify(e.message, 'error'))}>Remove</button>}</li>))}</ul>
          <form className="row" style={{ gap: 8 }} onSubmit={(e) => { e.preventDefault(); if (owner.trim().length > 1) api.priceOwner(owner.trim(), true).then((o) => { setOwners(o); setOwner(''); }).catch((er) => notify(er.message, 'error')); }}>
            <input className="grow" value={owner} placeholder="Name" onChange={(e) => setOwner(e.target.value)} aria-label="Price owner" />
            <button className="btn" disabled={owner.trim().length < 2}>Add a price owner</button>
          </form>
          <h3 style={{ margin: '6px 0 0' }}>Sign-in</h3>
          <p className="small muted" style={{ margin: 0 }}>{auth?.required
            ? `Sign-in is on: changes are recorded as the person signed in, and the team, the price owners and maker-checker go by who that is. ${auth.people.filter((p) => p.has_passphrase).length} people have a passphrase. Take every passphrase off to turn it off.`
            : 'Sign-in is off: the team matches the name in Working as. Setting a passphrase turns it on for everyone, so set one for each person who works here first, or they can only look.'}</p>
          <ul className="team-list">{(auth?.people ?? []).map((p) => (
            <li key={p.name}><span><b>{p.name}</b></span><span className="small muted">{p.has_passphrase ? 'has a passphrase' : 'no passphrase'}</span>
              {p.has_passphrase && (p.name.toLowerCase() === actor.toLowerCase() || isChecker()) && <button className="link-btn small" onClick={() => api.clearPassphrase(p.name).then(reloadAuth).catch((e) => notify(e.message, 'error'))}>Take it off</button>}</li>))}</ul>
          <form className="row" style={{ gap: 8, flexWrap: 'wrap' }} onSubmit={(e) => { e.preventDefault(); void savePass(); }}>
            {isChecker() && <select value={pass.name} onChange={(e) => setPass({ ...pass, name: e.target.value })} aria-label="Whose passphrase">
              <option value="">Mine ({actor})</option>{(auth?.people ?? []).filter((p) => p.name.toLowerCase() !== actor.toLowerCase()).map((p) => <option key={p.name} value={p.name}>{p.name}{passFor(p.name) ? '' : ' (none yet)'}</option>)}</select>}
            <input type="password" autoComplete="new-password" placeholder="Passphrase, 10 characters or more" value={pass.a} onChange={(e) => setPass({ ...pass, a: e.target.value })} />
            <input type="password" autoComplete="new-password" placeholder="Again" value={pass.b} onChange={(e) => setPass({ ...pass, b: e.target.value })} />
            <button className="btn" disabled={pass.a.length < 10 || !pass.b}>Set passphrase</button>
          </form>
        </div>
      </div>
    </div>
  );
}

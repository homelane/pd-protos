// Admin: people and roles (PD, 5 Nov 2026). Every person and agent is a member with one role; a role is a set of
// capabilities, and may be held to some categories of items. Admin holds everything; Approver, Creator, Viewer and Agent
// are defaults to change, and anyone who manages roles adds more. Each change is logged and undone from Activity.
import { useMemo, useState } from 'react';
import { get, post, type Access, type Cap, type CapDef, type OrgData, type OrgMember, type Role } from '../api';
import { Chip, Empty, ErrorLine, Field, Loading, PageHead, Panel, useAct, useData, useMe, when } from '../ui';

const GROUPS: CapDef['group'][] = ['See', 'Make', 'Approve', 'Undo', 'Admin'];
const SEE_ALWAYS = 'Every member sees the catalogue: items, their prices, masters, looks, rules and versions.';

function People({ a }: { a: Access }) {
  const { act, busy } = useAct();
  const { me, can } = useMe();
  const [name, setName] = useState('');
  const [roleKey, setRoleKey] = useState('creator');
  const live = a.roles.filter((r) => r.state === 'live');
  const mine = new Set(me?.caps ?? []);
  // nobody gives a role that does more than their own
  const givable = (r: Role) => r.caps.every((c) => mine.has(c));
  const agentRoles = live.filter((r) => r.caps.every((c) => a.caps.find((d) => d.key === c)?.agent));
  const save = (body: Record<string, unknown>, done: string) => act(() => post('/admin/people', body), done);
  const may = can('people.manage');
  return (
    <>
      {may && (
        <form className="row gap wrap block" onSubmit={(e) => { e.preventDefault(); save({ name, role: roleKey }, `${name} added as ${live.find((r) => r.key === roleKey)?.name}`).then((r) => r && setName('')); }}>
          <Field label="Name"><input value={name} onChange={(e) => setName(e.target.value)} placeholder="as their changes will show it" data-testid="person-name" /></Field>
          <Field label="Role"><select value={roleKey} onChange={(e) => setRoleKey(e.target.value)} data-testid="person-role">{live.filter((r) => r.key !== 'agent' && givable(r)).map((r) => <option key={r.key} value={r.key}>{r.name}</option>)}</select></Field>
          <button type="submit" className="primary" disabled={busy || !name.trim()} data-testid="person-add">Add a person</button>
          <span className="muted small">They sign in by choosing their name; they may set a passcode themselves.</span>
        </form>
      )}
      <div className="tablewrap">
        <table className="grid" data-testid="people">
          <thead><tr><th>Name</th><th>Role</th><th>State</th><th>Passcode</th><th>Last signed in</th><th>Added</th></tr></thead>
          <tbody>{a.people.map((p) => {
            const choices = p.kind === 'agent' ? agentRoles : live.filter((r) => r.key !== 'agent');
            return (
              <tr key={p.id} className={p.state === 'off' ? 'undone' : ''} data-person={p.id}>
                <td><b>{p.name}</b>{p.kind === 'agent' && <Chip tone="info">agent</Chip>}{p.name === me?.name && <Chip tone="live">you</Chip>}</td>
                <td>{may && p.name !== me?.name ? (
                  <select value={p.role} disabled={busy} onChange={(e) => save({ id: p.id, role: e.target.value }, `${p.name} is ${live.find((r) => r.key === e.target.value)?.name} now`)} aria-label={`${p.name}'s role`} data-testid={`role-of-${p.id}`}>
                    {choices.map((r) => <option key={r.key} value={r.key} disabled={!givable(r) && r.key !== p.role}>{r.name}</option>)}
                  </select>
                ) : a.roles.find((r) => r.key === p.role)?.name ?? p.role}</td>
                <td>{p.state === 'active' ? <Chip tone="live">active</Chip> : <Chip tone="old">off</Chip>}
                  {may && p.name !== me?.name && <button className="ghost sm" disabled={busy} onClick={() => save({ id: p.id, state: p.state === 'active' ? 'off' : 'active' }, `${p.name} ${p.state === 'active' ? 'switched off' : 'switched on'}`)}>{p.state === 'active' ? 'Switch off' : 'Switch on'}</button>}</td>
                <td>{p.kind === 'agent' ? <span className="muted small">acts as itself</span> : p.passcode ? <><Chip>set</Chip>{may && p.name !== me?.name && <button className="ghost sm" disabled={busy} onClick={() => act(() => post('/admin/people/passcode', { id: p.id }), `${p.name}'s passcode cleared`)}>Clear</button>}</> : <span className="muted small">none</span>}</td>
                <td className="small muted nowrap">{when(p.last_seen)}</td>
                <td className="small muted nowrap">{p.made_by}, {when(p.made_at)}</td>
              </tr>
            );
          })}</tbody>
        </table>
      </div>
    </>
  );
}

/** A role's name, what it's for and which categories it works on; a role nobody holds can be taken out. */
function RolePanel({ r, a, onClose }: { r: Role | null; a: Access; onClose: () => void }) {
  const { act, busy } = useAct();
  const [name, setName] = useState(r?.name ?? '');
  const [about, setAbout] = useState(r?.about ?? '');
  const [from, setFrom] = useState('viewer');
  const [scope, setScope] = useState<string[]>(r?.scope ?? []);
  const toggle = (k: string) => setScope(scope.includes(k) ? scope.filter((x) => x !== k) : [...scope, k]);
  const caps = r ? r.caps : a.roles.find((x) => x.key === from)?.caps ?? [];
  const save = () => act(() => post<{ key: string }>('/admin/roles', { ...(r ? { key: r.key } : {}), name, about, caps, scope, reason: r ? 'changed on Admin' : `added on Admin, from ${from}` }), r ? `${name} saved` : `${name} added: tick what it may do`).then((x) => x && onClose());
  return (
    <Panel title={r ? r.name : 'A new role'} sub={r && <>{r.built_in ? <Chip>built in</Chip> : <Chip tone="info">added by {r.made_by}</Chip>}<span className="muted">{r.holders.length ? r.holders.join(', ') : 'nobody holds it'}</span></>} onClose={onClose}>
      <form className="formgrid" onSubmit={(e) => { e.preventDefault(); void save(); }}>
        <Field label="Name"><input value={name} onChange={(e) => setName(e.target.value)} data-testid="role-name" /></Field>
        <Field label="What it is for"><input value={about} onChange={(e) => setAbout(e.target.value)} placeholder="who holds it, and what they do" /></Field>
        {!r && <Field label="Start from" hint="its capabilities, to change on the grid after"><select value={from} onChange={(e) => setFrom(e.target.value)} data-testid="role-from">{a.roles.filter((x) => x.state === 'live' && x.key !== 'agent').map((x) => <option key={x.key} value={x.key}>{x.name} ({x.caps.length})</option>)}</select></Field>}
        {r?.key !== 'admin' && (
          <Field label="Works on" hint={scope.length ? 'drafting, approving and publishing items in these categories only' : 'every category'}>
            <div className="row gap wrap">{a.categories.map((c) => <button type="button" key={c.key} className={`tab ${scope.includes(c.key) ? 'on' : ''}`} onClick={() => toggle(c.key)}>{c.key} <small>{c.items}</small></button>)}</div>
          </Field>
        )}
        <div className="row gap"><button type="submit" className="primary" disabled={busy || !name.trim()} data-testid="role-save">{r ? 'Save' : 'Add the role'}</button></div>
      </form>
      {r && !r.built_in && (
        <section className="block">
          <h3>Take it out</h3>
          <p className="small muted">{r.holders.length ? `${r.holders.join(', ')} hold it: give them another role first.` : 'Nobody holds it. Its changes keep its name; it can be put back from Activity.'}</p>
          <button className="danger" disabled={busy || r.holders.length > 0} onClick={() => act(() => post('/admin/roles/remove', { key: r.key }), `${r.name} taken out`).then((x) => x && onClose())}>Take out {r.name}</button>
        </section>
      )}
    </Panel>
  );
}

/** Every role against every capability: tick, then save the role. */
function Roles({ a }: { a: Access }) {
  const { act, busy } = useAct();
  const { can } = useMe();
  const may = can('roles.manage');
  const live = a.roles.filter((r) => r.state === 'live');
  const [draft, setDraft] = useState<Record<string, Cap[]>>({});
  const [open, setOpen] = useState<Role | 'new' | null>(null);
  const capsOf = (r: Role) => draft[r.key] ?? r.caps;
  const flip = (r: Role, c: Cap) => { const cur = capsOf(r); setDraft({ ...draft, [r.key]: cur.includes(c) ? cur.filter((x) => x !== c) : [...cur, c] }); };
  const dirty = (r: Role) => !!draft[r.key] && [...draft[r.key]].sort().join() !== [...r.caps].sort().join();
  const byGroup = useMemo(() => GROUPS.map((g) => ({ g, caps: a.caps.filter((c) => c.group === g) })), [a.caps]);
  const save = (r: Role) => act(() => post('/admin/roles', { key: r.key, name: r.name, about: r.about, caps: capsOf(r), scope: r.scope, reason: 'what it may do, changed on Admin' }), `${r.name} saved: it applies at once`).then((x) => { if (x) { const d = { ...draft }; delete d[r.key]; setDraft(d); } });
  return (
    <>
      <div className="row gap wrap block">
        <span className="muted">{SEE_ALWAYS} Admin holds every capability. An agent never approves, publishes, undoes or manages anyone.</span>
        <span className="grow" />
        {may && <button onClick={() => setOpen('new')} data-testid="role-add">Add a role</button>}
      </div>
      <div className="tablewrap">
        <table className="grid matrix" data-testid="roles">
          <thead>
            <tr><th>Capability</th>{live.map((r) => <th key={r.key} className="role-col">{may ? <button className="ghost sm" onClick={() => setOpen(r)} title={r.about}>{r.name}</button> : <span title={r.about}>{r.name}</span>}
              {may && dirty(r) && <div className="row gap" style={{ justifyContent: 'center' }}><button className="primary sm" disabled={busy} onClick={() => save(r)} data-testid={`role-save-top-${r.key}`}>Save</button></div>}</th>)}</tr>
            <tr className="sub"><td className="muted small">Held by</td>{live.map((r) => <td key={r.key} className="small muted role-col">{r.holders.length ? (r.holders.length > 2 ? `${r.holders.length} members` : r.holders.join(', ')) : 'nobody'}</td>)}</tr>
            <tr className="sub"><td className="muted small">Works on</td>{live.map((r) => <td key={r.key} className="small role-col">{r.scope.length ? r.scope.join(', ') : <span className="muted">every category</span>}</td>)}</tr>
          </thead>
          {byGroup.map(({ g, caps }) => (
            <tbody key={g}>
              <tr className="group"><th colSpan={live.length + 1}>{g}</th></tr>
              {caps.map((c) => (
                <tr key={c.key}>
                  <td><b>{c.label}</b>{c.scoped && <Chip>by category</Chip>}<div className="small muted">{c.what}</div></td>
                  {live.map((r) => {
                    const on = capsOf(r).includes(c.key);
                    const locked = !may || r.key === 'admin' || (r.key === 'agent' && !c.agent);
                    return (
                      <td key={r.key} className="role-col cell">
                        <input type="checkbox" checked={on} disabled={locked || busy} onChange={() => flip(r, c.key)} aria-label={`${r.name}: ${c.label}`}
                          title={r.key === 'admin' ? 'Admin holds everything' : r.key === 'agent' && !c.agent ? "never an agent's" : undefined} data-cap={`${r.key}:${c.key}`} />
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          ))}
          {may && Object.keys(draft).some((k) => dirty(live.find((r) => r.key === k)!)) && (
            <tfoot><tr><td className="muted small">Saved, a change applies at once, to everyone holding the role.</td>{live.map((r) => <td key={r.key} className="role-col">{dirty(r) && <span className="row gap"><button className="primary sm" disabled={busy} onClick={() => save(r)} data-testid={`role-save-${r.key}`}>Save</button><button className="ghost sm" onClick={() => { const d = { ...draft }; delete d[r.key]; setDraft(d); }}>Undo</button></span>}</td>)}</tr></tfoot>
          )}
        </table>
      </div>
      {a.roles.some((r) => r.state === 'removed') && <p className="muted small">Taken out: {a.roles.filter((r) => r.state === 'removed').map((r) => r.name).join(', ')}.</p>}
      {open && <RolePanel r={open === 'new' ? null : open} a={a} onClose={() => setOpen(null)} />}
    </>
  );
}

const money = (n: number | null) => (n == null ? '' : `₹${n.toLocaleString('en-IN')}`);

/** The sales organisation (discount system step 1): who reports to whom. A Sales Champ is a record here and never signs in. */
function Org() {
  const { data, error, reload } = useData(() => get<OrgData>('/admin/org'), []);
  const { act, busy } = useAct();
  const { can } = useMe();
  const may = can('people.manage');
  const [edit, setEdit] = useState<{ id?: string; name: string; level: number; reports_to: string; person_id: string; cities: string; units: string; cap_pct: string; cap_rs: string; external_ref: string } | null>(null);
  const tree = useMemo(() => {
    if (!data) return [] as { m: OrgMember; depth: number }[];
    const kids = new Map<string | null, OrgMember[]>();
    for (const m of data.members) kids.set(m.reports_to, [...(kids.get(m.reports_to) ?? []), m]);
    const out: { m: OrgMember; depth: number }[] = [];
    const walk = (id: string | null, depth: number) => { for (const m of (kids.get(id) ?? []).sort((a, b) => a.name.localeCompare(b.name))) { out.push({ m, depth }); walk(m.id, depth + 1); } };
    walk(null, 0);
    return out;
  }, [data]);
  if (!data) return <ErrorLine error={error} />;
  const lvl = (n: number) => data.levels.find((l) => l.level === n)!;
  const blank = { name: '', level: 2, reports_to: '', person_id: '', cities: '', units: '', cap_pct: '', cap_rs: '', external_ref: '' };
  const open = (m: OrgMember) => setEdit({ id: m.id, name: m.name, level: m.level, reports_to: m.reports_to ?? '', person_id: m.person_id ?? '', cities: (m.scope.cities ?? []).join(', '), units: (m.scope.units ?? []).join(', '), cap_pct: m.cap_pct == null ? '' : String(m.cap_pct), cap_rs: m.cap_rs == null ? '' : String(m.cap_rs), external_ref: m.external_ref ?? '' });
  const list = (s: string) => s.split(',').map((x) => x.trim()).filter(Boolean);
  const save = (e: NonNullable<typeof edit>) => act(() => post('/admin/org', { id: e.id, name: e.name, level: e.level, reports_to: e.level === 4 ? null : e.reports_to || null, person_id: e.level === 1 ? null : e.person_id || null, scope: { cities: list(e.cities), units: list(e.units) }, cap_pct: e.level === 1 ? null : e.cap_pct, cap_rs: e.level === 1 ? null : e.cap_rs, external_ref: e.external_ref }), e.id ? `${e.name} changed` : `${e.name} added`).then((r) => { if (r) { setEdit(null); reload(); } });
  const above = (level: number) => data.members.filter((m) => m.level > level && m.state === 'active');
  const signers = (level: number) => data.people.filter((p) => p.role === lvl(level).role && p.state === 'active');
  return (
    <>
      <p className="muted small">Who reports to whom, from the SVP Business down to the Sales Champ. A <b>Sales Champ never signs in to V2</b>: they are a record here (their manager, scope and, from the next step, their quota) and ask for a discount in Homebook. A manager is linked to the person who signs in as them. A manager's own cap is the most they may approve on one quote, and the lower of it and their level's cap applies.</p>
      <div className="row gap wrap meta">
        <Chip tone={data.check.ok ? 'live' : 'error'}>{data.check.ok ? `${data.check.members} in the tree, checked` : `${data.check.problems.length} problem${data.check.problems.length === 1 ? '' : 's'}`}</Chip>
        {may && <button onClick={() => setEdit({ ...blank })} data-testid="org-add">Add a person to the tree</button>}
      </div>
      {!data.check.ok && <ul className="stops">{data.check.problems.map((x, i) => <li key={i}>{x.problem}</li>)}</ul>}
      {edit && (
        <form className="formgrid block" onSubmit={(e) => { e.preventDefault(); save(edit); }} data-testid="org-form">
          <div className="row gap wrap">
            <Field label="Name"><input value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} data-testid="org-name" /></Field>
            <Field label="Level"><select value={edit.level} disabled={!!edit.id && data.members.some((m) => m.reports_to === edit.id)} onChange={(e) => setEdit({ ...edit, level: Number(e.target.value), person_id: '' })} data-testid="org-level">{data.levels.map((l) => <option key={l.level} value={l.level}>{l.level} · {l.name}</option>)}</select></Field>
            {edit.level < 4 && <Field label="Reports to"><select value={edit.reports_to} onChange={(e) => setEdit({ ...edit, reports_to: e.target.value })} data-testid="org-boss"><option value="">choose a manager</option>{above(edit.level).map((m) => <option key={m.id} value={m.id}>{m.name} · {lvl(m.level).name}</option>)}</select></Field>}
            {edit.level > 1 && <Field label="Signs in as" hint={`a person with the ${lvl(edit.level).name} role`}><select value={edit.person_id} onChange={(e) => setEdit({ ...edit, person_id: e.target.value })}><option value="">not yet</option>{signers(edit.level).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></Field>}
          </div>
          <div className="row gap wrap">
            <Field label="Cities" hint="comma separated; empty is all"><input value={edit.cities} onChange={(e) => setEdit({ ...edit, cities: e.target.value })} /></Field>
            <Field label="Business units" hint="comma separated; empty is all"><input value={edit.units} onChange={(e) => setEdit({ ...edit, units: e.target.value })} /></Field>
            {edit.level > 1 && <Field label="Own cap, percent" hint="most they may approve on one quote"><input type="number" min={0} max={100} step="0.1" value={edit.cap_pct} onChange={(e) => setEdit({ ...edit, cap_pct: e.target.value })} data-testid="org-cap-pct" /></Field>}
            {edit.level > 1 && <Field label="Own cap, rupees"><input type="number" min={0} value={edit.cap_rs} onChange={(e) => setEdit({ ...edit, cap_rs: e.target.value })} data-testid="org-cap-rs" /></Field>}
            <Field label="Homebook id" hint="how Homebook names them"><input value={edit.external_ref} onChange={(e) => setEdit({ ...edit, external_ref: e.target.value })} /></Field>
          </div>
          <div className="row gap"><button type="submit" className="primary" disabled={busy || !edit.name.trim()} data-testid="org-save">{edit.id ? 'Save' : 'Add'}</button><button type="button" className="ghost" onClick={() => setEdit(null)}>Cancel</button></div>
        </form>
      )}
      {!tree.length ? <Empty>No one yet. Start with the SVP Business, then the business unit heads, the managers and the sales champs under them.</Empty> : (
        <div className="tablewrap">
          <table className="grid" data-testid="org">
            <thead><tr><th>Name</th><th>Level</th><th>Signs in</th><th>Scope</th><th className="num">Own cap</th><th /></tr></thead>
            <tbody>{tree.map(({ m, depth }) => (
              <tr key={m.id} className={m.state === 'off' ? 'undone' : ''} data-org={m.id}>
                <td style={{ paddingLeft: 12 + depth * 22 }}><b>{m.name}</b>{m.external_ref && <span className="muted small"> {m.external_ref}</span>}{m.state === 'off' && <Chip tone="old">off</Chip>}</td>
                <td>{lvl(m.level).name}</td>
                <td>{m.level === 1 ? <span className="muted small">never, by design</span> : m.person_id ? data.people.find((p) => p.id === m.person_id)?.name ?? m.person_id : <span className="muted small">not linked</span>}</td>
                <td className="small">{[...(m.scope.cities ?? []), ...(m.scope.units ?? []), ...(m.scope.brands ?? [])].join(', ') || <span className="muted">all</span>}</td>
                <td className="num">{m.level === 1 ? '' : [m.cap_pct != null ? `${m.cap_pct}%` : '', money(m.cap_rs)].filter(Boolean).join(' / ') || <span className="muted small">its level's</span>}</td>
                <td className="right">{may && <button className="secondary sm" onClick={() => open(m)} data-testid={`org-edit-${m.id}`}>Change</button>}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      )}
    </>
  );
}

export default function Admin({ tab = 'people' }: { tab?: string }) {
  const { data, error } = useData(() => get<Access>('/admin/access'), []);
  const people = data?.people.filter((p) => p.kind === 'person' && p.state === 'active').length ?? 0;
  return (
    <>
      <PageHead title="Admin" line="Who works on the catalogue and what each may do. Every person and agent holds one role; the server checks it on every read of costs and every write. Each change here is logged, and undone from Activity." />
      <div className="filters">
        <a className={`tab ${tab === 'people' ? 'on' : ''}`} href="#/admin/people">People <small>{people}</small></a>
        <a className={`tab ${tab === 'roles' ? 'on' : ''}`} href="#/admin/roles">Roles <small>{data?.roles.filter((r) => r.state === 'live').length ?? ''}</small></a>
        <a className={`tab ${tab === 'org' ? 'on' : ''}`} href="#/admin/org" data-testid="admin-tab-org">Sales organisation</a>
      </div>
      <ErrorLine error={error} />
      {!data ? !error && <Loading /> : tab === 'roles' ? <Roles a={data} /> : tab === 'org' ? <Org /> : <People a={data} />}
    </>
  );
}

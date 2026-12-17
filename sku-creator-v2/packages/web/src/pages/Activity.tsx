// Activity: every change, newest first, with who made it, what it was and is, and its undo. An undo is a change of its
// own, so it can be undone too.
import { useState } from 'react';
import { get, type Change } from '../api';
import { Chip, Empty, ErrorLine, PageHead, said, UndoButton, useData, when } from '../ui';

const LAYERS = [
  { key: '', label: 'Everything' }, { key: 'cost', label: 'Costs' }, { key: 'policy', label: 'Policy' }, { key: 'rule', label: 'Rules' }, { key: 'offer', label: 'Offers' },
  { key: 'version', label: 'Versions' }, { key: 'item', label: 'Items' }, { key: 'set', label: 'Change sets' }, { key: 'master', label: 'Masters' }, { key: 'policy', label: 'Policy' },
];
const tone = (a: string) => (a.startsWith('version.publish') || a === 'set.publish' ? 'live' : a.startsWith('version') ? 'new' : a.startsWith('item') || a.startsWith('set') ? 'info' : a.startsWith('master') ? 'plain' : 'warn') as 'live' | 'new' | 'info' | 'plain' | 'warn';

export function ChangeRows({ rows, compact }: { rows: Change[]; compact?: boolean }) {
  if (!rows.length) return <Empty>No changes yet.</Empty>;
  return (
    <div className="tablewrap">
      <table className="grid activity" data-testid="activity">
        <thead><tr><th>#</th><th>When</th><th>Who</th><th>What</th><th>Of</th><th>Was</th><th>Is</th>{!compact && <th>Why</th>}<th /></tr></thead>
        <tbody>
          {rows.map((c) => (
            <tr key={c.id} className={c.undone_by ? 'undone' : ''} data-change={c.id} data-action={c.action}>
              <td className="num muted">{c.id}</td>
              <td className="nowrap">{when(c.at)}</td>
              <td className="by">{c.who}</td>
              <td><Chip tone={tone(c.action)}>{c.action}</Chip>{c.undoes && <span className="muted"> undoes #{c.undoes}</span>}</td>
              <td className="mono">{c.subject}{c.version_id && !c.subject.includes(c.version_id) && <span className="muted"> in {c.version_id}</span>}</td>
              <td className="muted val">{said(c.action, c.before)}</td>
              <td className="val">{said(c.action, c.after)}</td>
              {!compact && <td className="why">{c.reason ?? c.evidence ?? ''}</td>}
              <td className="nowrap right"><UndoButton c={c} small /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function Activity() {
  const [layer, setLayer] = useState('');
  const [pages, setPages] = useState(1);
  const { data, error } = useData(() => get<Change[]>('/activity', { action: layer, limit: String(100 * pages) }), [layer, pages]);
  return (
    <>
      <PageHead title="Activity" line="Every change to every layer, by a person or an agent, with what it was before. Undo makes a change of its own: a price version is never overwritten, so a published cost comes back through New." />
      <div className="filters">{LAYERS.map((l) => <button key={l.key} className={`tab ${layer === l.key ? 'on' : ''}`} onClick={() => { setLayer(l.key); setPages(1); }}>{l.label}</button>)}</div>
      <ErrorLine error={error} />
      {data && <ChangeRows rows={data} />}
      {data && data.length >= 100 * pages && <button className="secondary" onClick={() => setPages(pages + 1)}>Older</button>}
    </>
  );
}

// Home (PD, 8 Nov 2026: "What does a procurement person see? ... a category person ... core design ... D2M ... the pricing
// team ... a general viewer?"). Each role lands on its own: the numbers it looks after, what waits for it, and its
// sections' screens, each saying what it is for. Only what V2 holds, from the screens' own reads; a number a role may
// not see (a cost, a margin) is never asked for.
import { get, type Overview } from '../api';
import { Chip, Empty, PageHead, Stat, useData, useMe } from '../ui';
import { Icon } from '../icons';
import { PAGE_ICON, ROLE_WORK, SECTIONS, sectionsOf, type Section } from '../workspace';

export interface PageDef { key: string; label: string; what: string; sections: Section[] }
type T = { key: string; n: number };
interface Analytics {
  catalogue: { live: number; withdrawn: number; nucleus: { open: number; closed: number }; store: { open: number; closed: number }; v2: { open: number; closed: number } };
  prices: { priced: number; unpriced: number; margins: { floor: number; by_basis: { basis: string; items: number; median: number | null; under_floor: number }[] } | null };
  faults: { counts: Record<string, number>; at: string } | null;
  checkins: { waiting: number; checked_in: number; sent_back: number; median_hours: number | null };
  store_prices: { moved: number; up: number; down: number; last_read: string | null };
  dumps: { watch: { changes: number } | null };
}
interface Tile { label: string; value: string; sub?: string; href?: string; tone?: 'warn' | 'error' | 'live'; icon?: string }
const n = (x: number | null | undefined) => (x == null ? 'none' : x.toLocaleString('en-IN'));
const pc = (x: number | null | undefined) => (x == null ? 'none' : `${x}%`);

const TILE_ICON: Record<string, string> = {
  'Accessories in use': 'accessories', 'Costs assumed': 'rupee', "Store's prices moved": 'trend', 'New, being made': 'versions', 'Live and open to designs': 'items',
  'With no price': 'alert', 'Change sets and proposals': 'inbox', 'Waiting for check-in': 'checkin', 'Checked in, last 30 days': 'approvals', 'Sent back': 'inbox',
  'A must-have rule broken': 'rules', 'No SAP mapping': 'factory', 'Nucleus modules live': 'items', 'Under the margin floor': 'alert', 'Gross margin across projects': 'trend',
  'Waiting for your yes': 'approvals',
};
/** The numbers a role looks after, from what V2 holds. */
function tilesFor(role: string, o: Overview | null, a: Analytics | null, x: { waiting: number; checkin?: number; accUnpriced?: number; accInUse?: number; gm?: number | null }): Tile[] {
  const f = a?.faults?.counts ?? {};
  const open = a ? a.catalogue.nucleus.open + a.catalogue.store.open + a.catalogue.v2.open : null;
  const closed = a ? a.catalogue.nucleus.closed + a.catalogue.store.closed + a.catalogue.v2.closed : null;
  // the floor is on the woodwork (PD, 13 Oct 2026): modular items only, not the store's traded goods
  const under = a?.prices.margins ? a.prices.margins.by_basis.filter((b) => !['store', 'bought'].includes(b.basis)).reduce((s, b) => s + b.under_floor, 0) : null;
  const newTile: Tile = o?.new ? { label: 'New, being made', value: `${n(o.new.changes)} changes`, sub: o.new.check ? (o.new.check.fresh ? (o.new.check.ok ? 'its check passes' : 'its check fails') : 'changed since its check') : 'not checked yet', href: `#/versions/${encodeURIComponent(o.new.id)}`, tone: o.new.check?.fresh && o.new.check.ok ? 'live' : 'warn' } : { label: 'New, being made', value: 'None', sub: `Latest: ${o?.latest?.id ?? 'none'}`, href: '#/versions' };
  const waiting: Tile = { label: 'Waiting for your yes', value: n(x.waiting), href: '#/approvals', tone: x.waiting ? 'warn' : undefined };
  switch (role) {
    case 'procurement': return [
      { label: 'Accessories in use', value: n(x.accInUse), sub: `${n(x.accUnpriced)} with no rate: an item with one has no price`, href: '#/accessories', tone: x.accUnpriced ? 'warn' : undefined },
      { label: 'Costs assumed', value: n(f.cost_assumed), sub: 'live items costed from an assumption, not a buying price', href: '#/costs', tone: f.cost_assumed ? 'warn' : undefined },
      { label: "Store's prices moved", value: n(a?.store_prices.moved), sub: a ? `${n(a.store_prices.up)} up, ${n(a.store_prices.down)} down since the last read` : undefined, href: '#/analytics' },
      newTile,
    ];
    case 'category': return [
      { label: 'Live and open to designs', value: n(open), sub: `${n(closed)} closed to new designs, ${n(a?.catalogue.withdrawn)} withdrawn`, href: '#/items' },
      { label: 'With no price', value: n(f.no_price), sub: 'live items the version can\'t price', href: '#/items', tone: f.no_price ? 'warn' : undefined },
      { label: 'Change sets and proposals', value: n((o?.sets ?? 0) + (o?.proposals ?? 0)), sub: `${n(o?.sets)} change sets, ${n(o?.proposals)} items`, href: '#/approvals' },
      { label: 'Accessories in use', value: n(x.accInUse), href: '#/accessories' },
    ];
    case 'core-design': return [
      { label: 'Waiting for check-in', value: n(x.checkin ?? a?.checkins.waiting), href: '#/checkin', tone: (x.checkin ?? 0) > 0 ? 'warn' : undefined },
      { label: 'Checked in, last 30 days', value: n(a?.checkins.checked_in), sub: a?.checkins.median_hours != null ? `${a.checkins.median_hours} hours to check in, the middle` : undefined, href: '#/analytics' },
      { label: 'Sent back', value: n(a?.checkins.sent_back), href: '#/analytics' },
      { label: 'A must-have rule broken', value: n(f.rule_broken), sub: 'live items, in the Checker\'s newest sweep', href: '#/rules', tone: f.rule_broken ? 'warn' : undefined },
    ];
    case 'd2m': return [
      { label: 'No SAP mapping', value: n(f.no_erp), sub: 'live items without their SAP fields', href: '#/items', tone: f.no_erp ? 'warn' : undefined },
      { label: 'A must-have rule broken', value: n(f.rule_broken), href: '#/rules', tone: f.rule_broken ? 'warn' : undefined },
      { label: 'Waiting for check-in', value: n(x.checkin ?? a?.checkins.waiting), href: '#/checkin' },
      { label: 'Nucleus modules live', value: n(a?.catalogue.nucleus.open), sub: `${n(a?.catalogue.store.open)} traded store items`, href: '#/drawings' },
    ];
    case 'pricing': return [
      newTile,
      { label: 'Under the margin floor', value: n(under), sub: a?.prices.margins ? `modular items under ${a.prices.margins.floor}% at list` : 'your role does not see margins', href: '#/analytics', tone: under ? 'warn' : undefined },
      { label: 'Gross margin across projects', value: pc(x.gm), sub: 'as things are, with cancellations', href: '#/projects' },
      { label: 'With no price', value: n(f.no_price), href: '#/items', tone: f.no_price ? 'warn' : undefined },
    ];
    case 'viewer': return [
      { label: 'Live and open to designs', value: n(open), href: '#/catalogue' },
    ];
    default: return [
      waiting, newTile,
      { label: 'Waiting for check-in', value: n(x.checkin ?? a?.checkins.waiting), href: '#/checkin' },
      { label: 'Live and open to designs', value: n(open), sub: `${n(closed)} closed`, href: '#/items' },
    ];
  }
}

export default function Home({ pages, sections, overview, waiting, role }: { pages: PageDef[]; sections: Section[]; overview: Overview | null; waiting: number; role: { key: string; name: string } }) {
  const { can } = useMe();
  const a = useData(() => get<Analytics>('/analytics'), []);
  const wantsCheckin = ['core-design', 'd2m', 'admin', 'approver', 'creator'].includes(role.key);
  const ci = useData(() => (wantsCheckin ? get<{ items: { id: number; code: string; name: string; state: string; made_by: string; risk: string | null }[] }>('/checkin') : Promise.resolve(null)), [wantsCheckin]);
  const wantsAcc = ['procurement', 'category'].includes(role.key);
  const acc = useData(() => (wantsAcc ? get<{ rows: { items: number; priced: boolean }[] }>('/accessories') : Promise.resolve(null)), [wantsAcc]);
  const wantsGm = role.key === 'pricing' && can('see.costs');
  const pr = useData(() => (wantsGm ? get<{ aggregate: { actual: { gm_pct: number | null } } }>('/projects') : Promise.resolve(null)), [wantsGm]);
  const inUse = acc.data?.rows.filter((r) => r.items > 0);
  const waitingCi = ci.data?.items.filter((x) => x.state === 'waiting' || x.state === 'not checked yet') ?? [];
  const tiles = tilesFor(role.key, overview, a.data, { waiting, checkin: ci.data ? waitingCi.length : undefined, accInUse: inUse?.length, accUnpriced: inUse?.filter((r) => !r.priced).length, gm: pr.data?.aggregate.actual.gm_pct ?? null });
  const placed = new Set<string>();
  const accent = SECTIONS[sectionsOf({ role: role.key, caps: [] })[0] ?? 'catalogue'].accent;
  return (
    <>
      <PageHead title={role.name} line={ROLE_WORK[role.key] ?? 'Your work in V2.'} />
      <div className="stats home-tiles">
        {tiles.map((t) => (
          <a key={t.label} className="home-tile" href={t.href} data-tile={t.label}><Stat label={t.label} value={t.value} sub={t.sub} tone={t.tone} icon={t.icon ?? TILE_ICON[t.label] ?? 'more'} accent={accent} /></a>
        ))}
      </div>
      {wantsCheckin && waitingCi.length > 0 && (
        <section className="block">
          <h3><Icon name="checkin" />Waiting for check-in</h3>
          <div className="tablewrap"><table className="grid small"><tbody>{waitingCi.slice(0, 6).map((x) => (
            <tr key={x.id} className="click" onClick={() => { location.hash = `#/checkin/${x.id}`; }}><td className="mono">{x.code}</td><td>{x.name}</td><td>{x.risk && <Chip tone={x.risk === 'high' ? 'error' : x.risk === 'medium' ? 'warn' : 'live'}>{x.risk} risk</Chip>}</td><td className="small muted">{x.made_by}</td></tr>
          ))}</tbody></table></div>
        </section>
      )}
      {role.key === 'viewer' && <p><a className="button" href="#/catalogue"><Icon name="catalogue" />Open the catalogue</a></p>}
      <h3 className="home-h">Your work</h3>
      {!pages.length ? <Empty>No screens for your role.</Empty> : (
        <div className="home-sections">
          {sections.map((s) => {
            const mine = pages.filter((p) => p.sections.includes(s) && !placed.has(p.key));
            mine.forEach((p) => placed.add(p.key));
            if (!mine.length) return null;
            return (
              <div key={s} className="home-section" data-section={s} style={{ ['--accent' as string]: SECTIONS[s].accent }}>
                <div className="home-section-head"><span className="home-section-icon"><Icon name={SECTIONS[s].icon} size={18} stroke={2} /></span><div><b>{SECTIONS[s].label}</b><div className="small muted">{SECTIONS[s].what}</div></div></div>
                <div className="home-links">{mine.map((p) => <a key={p.key} href={`#/${p.key}`} className="home-link" title={p.what}><Icon name={PAGE_ICON[p.key] ?? 'more'} size={16} />{p.label}</a>)}</div>
              </div>
            );
          })}
        </div>
      )}
    </>
  );
}

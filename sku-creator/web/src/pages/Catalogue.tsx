import { CATALOGUE_INFO, CATALOGUE_LINES, formatINR, type CatalogueLine, type Pricing, type PricingModel } from '@sku/core';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../lib/api';
import { KIND_INFO } from '../lib/meta';

interface Row {
  sku_id: string; code: string; name: string; kind: keyof typeof KIND_INFO; catalogue: CatalogueLine; category_name: string; version_no: number; version_id: string;
  width_mm: number | null; depth_mm: number | null; height_mm: number | null; pricing_model: PricingModel | null; pricing: Pricing;
  parameters: unknown[]; slots: unknown[]; interfaces: { interface_code: string; role: string }[]; generator_key: string | null;
}

/** A live price as a rule: Rs 12,000, Rs 1,850 / rft, Rs 40 / sqft ... */
export function priceRule(r: { pricing_model: PricingModel | null; pricing: Pricing | null }) {
  const p = r.pricing ?? {};
  switch (r.pricing_model) {
    case 'fixed': return p.mrp ? formatINR(p.mrp) : '';
    case 'per_length': return p.rate_per_rft ? `${formatINR(p.rate_per_rft)} / rft` : '';
    case 'per_area': return p.rate_per_sqft ? `${formatINR(p.rate_per_sqft)} / sqft` : '';
    case 'composite': return (p.terms ?? []).map((t) => `${formatINR(t.rate)} / ${t.metric.replace(/_/g, ' ')}`).join(' + ');
    default: return '';
  }
}

/** The feed a room builder or configurator reads (GET /api/catalogue): live versions only, as a table or JSON. */
export function CatalogueFeed({ line, q }: { line: CatalogueLine | ''; q: string }) {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [raw, setRaw] = useState(false);
  const needle = q.trim().toLowerCase();
  const shown = (rows ?? []).filter((r) => (!line || r.catalogue === line) && (!needle || `${r.code} ${r.name} ${r.category_name}`.toLowerCase().includes(needle)));
  useEffect(() => { api.catalogue().then((r) => setRows(r as unknown as Row[])); }, []);
  return (
    <div className="col" style={{ gap: 12 }}>
      <div className="row" style={{ gap: 12 }}>
        <p className="small muted" style={{ margin: 0, flex: 1 }}>Read by SpaceCraft, quotes and any configurator from <code>GET /api/catalogue</code>: current SKUs, live version only. Drafts, versions in a Category check and discontinued SKUs never appear here.</p>
        <button className="btn small" onClick={() => setRaw((r) => !r)}>{raw ? 'Show table' : 'Show JSON'}</button>
      </div>
      {!rows ? <div className="skeleton" /> : raw ? (
        <pre className="card card-pad mono" style={{ overflow: 'auto', maxHeight: '70vh' }}>{JSON.stringify(shown, null, 2)}</pre>
      ) : (
        <div className="card" style={{ overflow: 'auto' }}>
          <table className="tbl catalogue-table">
            <thead><tr><th>SKU</th><th>Kind</th><th>Category</th><th>Size (W x D x H mm)</th><th>Parameters</th><th>Fits</th><th>Price rule</th><th>Exports</th></tr></thead>
            <tbody>
              {CATALOGUE_LINES.filter((l) => shown.some((r) => r.catalogue === l)).flatMap((l) => [
                <tr key={l} className="line-row"><td colSpan={8}>{CATALOGUE_INFO[l].label} · {CATALOGUE_INFO[l].tagline} <span className="small muted">({shown.filter((r) => r.catalogue === l).length})</span></td></tr>,
                ...shown.filter((r) => r.catalogue === l).map((r) => (
                <tr key={r.sku_id}>
                  <td className="wrap"><Link to={`/sku/${r.sku_id}`}><b>{r.code}</b></Link> v{r.version_no}<br /><span className="small">{r.name}</span></td>
                  <td><span className={`badge kind-${r.kind}`}>{KIND_INFO[r.kind].label}</span></td>
                  <td>{r.category_name}</td>
                  <td className="mono">{r.width_mm ? `${r.width_mm} x ${r.depth_mm} x ${r.height_mm}` : r.kind === 'hosted' ? 'from the room' : '-'}</td>
                  <td>{r.parameters.length}</td>
                  <td className="small">{r.interfaces.map((i) => `${i.role} ${i.interface_code}`).join(', ') || '-'}</td>
                  <td>{priceRule(r) || '-'}</td>
                  <td className="small">
                    <a href={`/api/versions/${r.version_id}/model.glb`}>GLB</a>
                    {r.generator_key && <> · <a href={`/api/versions/${r.version_id}/plan.svg`} target="_blank" rel="noreferrer">Plan</a> · <a href={`/api/versions/${r.version_id}/elevation.svg`} target="_blank" rel="noreferrer">Elevation</a></>}
                    {r.generator_key?.startsWith('modular.') && <> · <a href={`/api/versions/${r.version_id}/cutlist.csv`}>Cut list</a></>}
                  </td>
                </tr>
              ))])}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

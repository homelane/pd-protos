// The files kept with a home, as the ledger holds them (file.stored events; the bytes in its file store), by the
// stage they belong to. Each one opens or saves from the ledger, recordings play here, pictures show small. Files the
// flow made (server/src/filemaker.js) say so; the rest came from the apps. A role that may not see money sees
// quotations, receipts and the contract listed, not opened.
import { LEDGER } from '../lib/api.js'
import { APPS } from '../lib/apps.js'
import { fmtD } from '../model/rules.js'

const FILE_KIND = {
  floor_plan: 'Floor plan',
  recording: 'Recording',
  transcript: 'Transcript',
  presentation: 'Presentation',
  drawing: 'Drawing',
  quote: 'Quotation',
  receipt: 'Receipt',
  contract: 'Contract',
  bom: 'BOM',
  cut_list: 'Cut list',
  cutting_plan: 'Cutting plan',
  packing_list: 'Packing list',
  timeline: 'Customer timeline',
  items: 'Items raised',
  photo: 'Photo',
  qc_report: 'QC report',
  certificate: 'Certificate',
  other: 'File',
}
const MONEY_KINDS = new Set(['quote', 'receipt', 'contract'])
const fileSize = (b) => (b >= 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round((b || 0) / 1024))} KB`)
export const fileUrl = (f, download) => `${LEDGER.url}/api/files/${f.sha256}${download ? '?download=1' : ''}`

// the stages, by the day each one ended on this home
function fileStagesOf(s) {
  const t = (x) => (x ? new Date(x).getTime() : null)
  const task = (id) => s && s.tasks && s.tasks[id] && s.tasks[id].actual
  return [
    { key: 'pre', label: 'Before booking', until: t(s && s.bookedAt) },
    { key: 'design', label: 'Booking to ready to produce', until: t(task('ready_to_produce')) },
    { key: 'make', label: 'Production and delivery', until: t(task('deliver_at_site')) },
    { key: 'site', label: 'At site', until: null },
  ]
}
// a file belongs to the first stage that had not ended when it was made (a stage ends at the end of its day;
// before booking ends at the booking itself)
const FILE_DAY_MS = 86400000
function fileStageOf(stages, at) {
  const x = new Date(at).getTime()
  for (const st of stages) {
    if (st.until == null) return st.key
    if (st.key === 'pre' ? x < st.until : x < st.until + FILE_DAY_MS) return st.key // what lands with the booking belongs to it
  }
  return 'site'
}

function FileRow({ f, money, live }) {
  const hidden = MONEY_KINDS.has(f.kind) && !money
  const app = APPS[f.app] || null
  const can = live && !hidden
  return (
    <div className="hf__row">
      <span className="hf__kind" style={{ '--hue': app ? app.hue : '#64748b' }}>
        {FILE_KIND[f.kind] || FILE_KIND.other}
      </span>
      <div className="hf__main">
        <div className="hf__name">{f.name}</div>
        <div className="small muted">
          {[app && app.label, f.made === 'roster' ? 'made by the flow' : null, fmtD(f.at), fileSize(f.bytes)].filter(Boolean).join(' · ')}
          {f.note && !hidden ? ` · ${f.note}` : ''}
        </div>
        {can && f.mime.startsWith('audio/') && <audio className="hf__audio" controls preload="none" src={fileUrl(f)} />}
        {can && f.mime.startsWith('image/') && (
          <a href={fileUrl(f)} target="_blank" rel="noreferrer">
            <img className="hf__thumb" src={fileUrl(f)} alt={f.name} loading="lazy" />
          </a>
        )}
      </div>
      <div className="hf__act">
        {hidden ? (
          <span className="small muted">amounts hidden for this role</span>
        ) : can ? (
          <>
            <a href={fileUrl(f)} target="_blank" rel="noreferrer">
              Open
            </a>
            <a href={fileUrl(f, true)}>Save</a>
          </>
        ) : null}
      </div>
    </div>
  )
}

export function HomeFiles({ files, money, s }) {
  if (!files || !files.length) return null
  const live = LEDGER.online
  const stages = fileStagesOf(s)
  const list = [...files].sort((a, b) => new Date(a.at) - new Date(b.at))
  const groups = stages
    .map((st) => ({ ...st, files: list.filter((f) => fileStageOf(stages, f.at) === st.key) }))
    .filter((g) => g.files.length)
  const made = list.filter((f) => f.made === 'roster').length
  return (
    <section className="card pad hf">
      <div className="eyebrow">Files kept with this home</div>
      <p className="small muted hf__lead">
        {list.length} files on the ledger: {list.length - made} from the apps, {made} made by the flow as each step happened.
        {live ? ' Open one, or save it.' : ' The ledger is not running, so they are listed but cannot be opened.'}
      </p>
      {groups.map((g) => (
        <div key={g.key} className="hf__group">
          <div className="hf__stage">
            {g.label} <span className="muted">· {g.files.length}</span>
          </div>
          <div className="hf__list">
            {g.files.map((f) => (
              <FileRow key={f.eid} f={f} money={money} live={live} />
            ))}
          </div>
        </div>
      ))}
    </section>
  )
}

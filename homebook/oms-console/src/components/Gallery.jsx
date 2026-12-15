import { useState, useEffect } from 'react'
import { photoUrl, photoMeta, fmtBytes } from '../lib/photos.js'
import { fmtD } from '../model/rules.js'

// The photos on a home. Ids come from the ledger; bytes come from the device store. A photo taken on
// another device shows as a labelled tile: it exists on the server, not here. Tap a tile to see it large.
export function PhotoTile({ item, onOpen }) {
  const [url, setUrl] = useState(undefined)
  useEffect(() => {
    let alive = true
    photoUrl(item.id).then((u) => {
      if (alive) setUrl(u)
    })
    return () => {
      alive = false
    }
  }, [item.id])
  if (url === undefined) return <div className="gal__tile gal__tile--wait" />
  if (!url)
    return (
      <div className="gal__tile gal__tile--remote" title="Taken on another device; on the server">
        <span>☁︎</span>
        <small>{item.label}</small>
      </div>
    )
  return (
    <button type="button" className="gal__tile" onClick={() => onOpen && onOpen({ ...item, url })}>
      <img src={url} alt={item.label} />
      <small>{item.label}</small>
    </button>
  )
}

export function Gallery({ items, empty = 'No photos yet.' }) {
  const [open, setOpen] = useState(null)
  const [meta, setMeta] = useState(null)
  useEffect(() => {
    if (open) photoMeta(open.id).then(setMeta)
    else setMeta(null)
  }, [open && open.id])
  if (!items.length) return <div className="muted small">{empty}</div>
  const byDay = {}
  for (const it of items) {
    const k = fmtD(it.at)
    ;(byDay[k] = byDay[k] || []).push(it)
  }
  return (
    <>
      {Object.entries(byDay).map(([day, list]) => (
        <div key={day} className="gal__day">
          <div className="gal__h">
            {day} · {list.length}
          </div>
          <div className="gal">
            {list.map((it) => (
              <PhotoTile key={it.id} item={it} onOpen={setOpen} />
            ))}
          </div>
        </div>
      ))}
      {open && (
        <div className="gal__view" onClick={() => setOpen(null)}>
          <img src={open.url} alt={open.label} />
          <div className="gal__cap">
            {open.label} · {fmtD(open.at)}
            {meta ? ` · ${meta.w} × ${meta.h} · ${fmtBytes(meta.size)}` : ''}
            <span> · stored on this device</span>
          </div>
        </div>
      )}
    </>
  )
}

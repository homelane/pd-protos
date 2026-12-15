'use client'
// Restyle, P0: a photo of your room -> which room -> a HomeLane look -> the room restyled, with pieces like it.
import { useEffect, useRef, useState } from 'react'

type Style = { id: string; name: string; words: string[]; samples: string[] }
type Room = { key: string; name: string; styles: Style[] }
type Match = { ref: string; kind: string; thumb: string }
type Job = { status: 'queued' | 'working' | 'done' | 'failed'; style: Style; result?: string; mock?: boolean; matches?: Match[]; error?: string }

const MAX_SIDE = 1600

function deviceId() {
  try {
    let id = localStorage.getItem('restyle-device')
    if (!id) { id = crypto.randomUUID(); localStorage.setItem('restyle-device', id) }
    return id
  } catch { return 'anon' }
}

// shrink a photo on the phone before it goes up, as JPEG
async function toJpeg(src: Blob): Promise<string> {
  const bmp = await createImageBitmap(src)
  const k = Math.min(1, MAX_SIDE / Math.max(bmp.width, bmp.height))
  const c = document.createElement('canvas')
  c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k)
  c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height)
  return c.toDataURL('image/jpeg', 0.88)
}

export default function Page() {
  const [rooms, setRooms] = useState<Room[]>([])
  const [photo, setPhoto] = useState<string | null>(null)
  const [room, setRoom] = useState<string | null>(null)
  const [style, setStyle] = useState<string | null>(null)
  const [job, setJob] = useState<Job | null>(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const file = useRef<HTMLInputElement>(null)
  const top = useRef<HTMLDivElement>(null)

  useEffect(() => {
    fetch('/api/rooms').then((r) => r.json()).then(setRooms).catch(() => setErr('Restyle is not reachable right now.'))
  }, [])

  const current = rooms.find((r) => r.key === room)

  async function pick(f: File | undefined) {
    if (!f) return
    setErr(null)
    try { setPhoto(await toJpeg(f)); setJob(null) } catch { setErr('That photo could not be read. Try a JPEG or PNG.') }
  }

  async function sample() {
    setErr(null)
    const r = await fetch('/api/sample/living')
    if (!r.ok) return setErr('No sample room right now.')
    setPhoto(await toJpeg(await r.blob())); setRoom('living'); setStyle(null); setJob(null)
  }

  async function go() {
    if (!photo || !room || !style) return
    setBusy(true); setErr(null); setJob(null)
    top.current?.scrollIntoView({ behavior: 'smooth' })
    try {
      const r = await fetch('/api/restyle', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ room, style, photo, device: deviceId() }) })
      const b = await r.json()
      if (!r.ok) throw new Error(b.error || 'Something went wrong.')
      for (;;) {
        await new Promise((ok) => setTimeout(ok, 700))
        const j: Job = await (await fetch(`/api/jobs/${b.job}`)).json()
        if (j.status === 'done') { setJob(j); break }
        if (j.status === 'failed') throw new Error(j.error || 'Something went wrong.')
      }
    } catch (e) { setErr((e as Error).message) } finally { setBusy(false) }
  }

  function again() { setJob(null); setStyle(null); setTimeout(() => document.getElementById('styles')?.scrollIntoView({ behavior: 'smooth' }), 50) }

  return (
    <main className="wrap" ref={top}>
      <div className="brand">HomeLane · Restyle</div>

      {busy && (
        <div className="wait"><div className="spinner" /><div><b>Restyling your room</b><div className="muted">This takes a few seconds.</div></div></div>
      )}

      {!busy && job && photo && (
        <Result photo={photo} job={job} onAgain={again} />
      )}

      {!busy && !job && (
        <>
          <h1>See your room in a HomeLane look</h1>
          <p className="lead">Take a photo of a room, pick a look you like, and we restyle it for you.</p>

          <input ref={file} type="file" accept="image/*" capture="environment" hidden onChange={(e) => pick(e.target.files?.[0])} />
          {photo ? (
            <div className="photo">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={photo} alt="Your room" />
              <button className="change" onClick={() => file.current?.click()}>Change photo</button>
            </div>
          ) : (
            <div className="row">
              <button className="btn primary" onClick={() => file.current?.click()}>Take or upload a photo</button>
              <button className="btn ghost" onClick={sample}>Try a sample room</button>
            </div>
          )}

          {photo && (
            <section className="step">
              <h2>Which room is this?</h2>
              <div className="chips">
                {rooms.map((r) => (
                  <button key={r.key} className={`chip ${room === r.key ? 'on' : ''}`} onClick={() => { setRoom(r.key); setStyle(null) }}>{r.name}</button>
                ))}
              </div>
            </section>
          )}

          {photo && current && (
            <section className="step" id="styles">
              <h2>Pick a look</h2>
              <div className="grid">
                {current.styles.map((s) => (
                  <button key={s.id} className={`style ${style === s.id ? 'on' : ''}`} onClick={() => setStyle(s.id)}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={s.samples[0]} alt="" loading="lazy" />
                    <div className="t"><div className="n">{s.name}</div><div className="w">{s.words.join(' · ')}</div></div>
                  </button>
                ))}
              </div>
            </section>
          )}

          {photo && current && (
            <div className="sticky">
              <button className="btn primary full" disabled={!style} onClick={go}>{style ? 'Restyle my room' : 'Pick a look'}</button>
            </div>
          )}
        </>
      )}

      {err && <div className="err">{err}</div>}
    </main>
  )
}

function Result({ photo, job, onAgain }: { photo: string; job: Job; onAgain: () => void }) {
  const [x, setX] = useState(50)
  const box = useRef<HTMLDivElement>(null)
  const move = (clientX: number) => {
    const r = box.current!.getBoundingClientRect()
    setX(Math.max(0, Math.min(100, ((clientX - r.left) / r.width) * 100)))
  }
  return (
    <>
      <h1>{job.style.name}</h1>
      <p className="lead">Your room, restyled. Drag to compare.</p>
      <div
        ref={box}
        className="compare"
        style={{ ['--x' as string]: `${x}%` }}
        onPointerDown={(e) => { (e.target as HTMLElement).setPointerCapture(e.pointerId); move(e.clientX) }}
        onPointerMove={(e) => { if (e.buttons) move(e.clientX) }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={job.result} alt="Your room restyled" />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="before" src={photo} alt="Your room before" />
        <div className="bar" /><div className="knob">⇆</div>
        <span className="tag" style={{ left: 10 }}>Before</span>
        <span className="tag" style={{ right: 10 }}>After</span>
      </div>
      {job.mock && <div className="note">Colour preview. The full AI restyle, with new furniture, is coming soon.</div>}

      <section className="step">
        <h2>The look</h2>
        <div className="look">
          {job.style.samples.map((s) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img key={s} src={s} alt={`${job.style.name} in a HomeLane home`} />
          ))}
        </div>
      </section>

      {!!job.matches?.length && (
        <section className="step">
          <h2>Pieces like these from HomeLane</h2>
          <div className="pieces">
            {job.matches.map((m) => (
              <div className="piece" key={m.ref}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={m.thumb} alt={m.kind} loading="lazy" />
                {m.kind}
              </div>
            ))}
          </div>
        </section>
      )}

      <div className="sticky row">
        <button className="btn primary" style={{ flex: 1 }} onClick={onAgain}>Try another look</button>
      </div>
    </>
  )
}

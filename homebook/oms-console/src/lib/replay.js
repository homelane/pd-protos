// Looking back, in the phone apps (16 Oct 2026): InsitePro and the vendor app can show the book as it stood at a past
// moment, read only, so a finished journey (journey 10) can be walked step by step. The moment comes from the page's
// address (?at=2026-09-17T13:10:00+05:30) or from the page that frames the app (the site flow player posts
// { kind: 'homebook.replay', at, as, open }). at: null comes back to today.
import { useState, useEffect } from 'react'
import { setReplay, replayAt } from './api.js'

export function useReplay(onChange) {
  // the moment counts once the sandbox's day has arrived (api.js), so it is read on every render, not kept here
  const [, setN] = useState(() => {
    const q = new URLSearchParams(window.location.search).get('at')
    if (q) setReplay(q)
    return 0
  })
  const bump = () => setN((n) => n + 1)
  useEffect(() => {
    const on = (m) => {
      const x = m.data
      if (!x || x.kind !== 'homebook.replay') return
      setReplay(x.at || null)
      bump()
      if (onChange) onChange(x)
    }
    window.addEventListener('message', on)
    // the frame asks once the app is listening, so a step chosen before it loaded still lands
    if (window.parent && window.parent !== window) window.parent.postMessage({ kind: 'homebook.ready', app: window.ROSTER_SOURCE || null }, '*')
    return () => window.removeEventListener('message', on)
  }, [])
  const back = () => {
    setReplay(null)
    const u = new URL(window.location.href)
    if (u.searchParams.has('at')) {
      u.searchParams.delete('at')
      window.history.replaceState(null, '', u.toString())
    }
    bump()
    if (onChange) onChange({ at: null })
  }
  return { at: replayAt(), back }
}
// "Thu 17 Sep, 13:10": the moment a look back stands at, in the phone's words
export function replayLabel(at) {
  if (!at) return ''
  const d = new Date(at)
  const day = d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' })
  const t = d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: false })
  return `${day}, ${t}`
}

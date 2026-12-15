// A headless Chrome for the release gate's browser runs, driven over its DevTools protocol with Node's own WebSocket
// (no install). Its own throwaway profile; reaches only this machine and the CDNs the pages load their libraries from:
// Claude's API is mapped to nowhere, and SpaceCraft's key file is answered with nothing, so no key is read and no call
// leaves the machine. The debugging port is on 127.0.0.1.
import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { freePort } from '../lib.mjs'

// The Mac's Chrome, or Debian's Chromium in the Protos containers (containers/spacecraft/Dockerfile, target visitors)
const CHROME = ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/Applications/Chromium.app/Contents/MacOS/Chromium', '/usr/bin/chromium'].find((f) => existsSync(f))
// In a container Chromium's own sandbox can't start (no user namespaces); the container is the sandbox there
const LINUX = process.platform === 'linux' ? ['--no-sandbox', '--disable-dev-shm-usage'] : []
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

export const hasChrome = () => !!CHROME

export async function launch({ profile, width = 1600, height = 1000 } = {}) {
  if (!CHROME) throw new Error('Google Chrome is not installed in /Applications (or Chromium in /usr/bin)')
  mkdirSync(profile, { recursive: true })
  const port = await freePort()
  const proc = spawn(CHROME, [...LINUX, '--headless=new', `--remote-debugging-port=${port}`, '--remote-debugging-address=127.0.0.1', `--user-data-dir=${profile}`,
    '--use-angle=swiftshader', '--enable-unsafe-swiftshader', `--window-size=${width},${height}`, '--hide-scrollbars', '--no-first-run', '--no-default-browser-check',
    '--disable-background-networking', '--disable-component-update', '--disable-sync', '--host-resolver-rules=MAP api.anthropic.com ~NOTFOUND', 'about:blank'], { stdio: 'ignore' })
  let list = null
  for (let k = 0; k < 60 && !list; k++) { try { const l = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json(); if (l.some((t) => t.type === 'page')) list = l } catch {} if (!list) await sleep(250) }
  if (!list) { proc.kill('SIGKILL'); throw new Error('Chrome did not start') }
  const ws = new WebSocket(list.find((t) => t.type === 'page').webSocketDebuggerUrl)
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = () => rej(new Error('could not reach Chrome')) })
  let id = 0
  const pending = new Map(), errors = [], handlers = []
  ws.onmessage = (m) => {
    const d = JSON.parse(m.data)
    if (d.id && pending.has(d.id)) { const p = pending.get(d.id); pending.delete(d.id); d.error ? p.rej(new Error(d.error.message)) : p.res(d.result) }
    if (d.method === 'Runtime.exceptionThrown') errors.push(String((d.params.exceptionDetails.exception || {}).description || d.params.exceptionDetails.text).split('\n')[0])
    if (d.method === 'Runtime.consoleAPICalled' && d.params.type === 'error') errors.push(d.params.args.map((a) => a.value || a.description || '').join(' ').split('\n')[0])
    for (const h of handlers) h(d)
  }
  const send = (method, params = {}) => new Promise((res, rej) => { const i = ++id; pending.set(i, { res, rej }); ws.send(JSON.stringify({ id: i, method, params })) })
  await send('Runtime.enable'); await send('Page.enable')
  await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false })
  // SpaceCraft's key file: answered with nothing, so the page never holds a key
  await send('Fetch.enable', { patterns: [{ urlPattern: '*spacecraft-claude-key.js*' }] })
  handlers.push((d) => { if (d.method === 'Fetch.requestPaused') send('Fetch.fulfillRequest', { requestId: d.params.requestId, responseCode: 200, responseHeaders: [{ name: 'Content-Type', value: 'text/javascript' }], body: Buffer.from('/* no key in a release check */').toString('base64') }).catch(() => {}) })

  const page = {
    errors,
    /** Evaluates an expression in the page; awaits a promise it returns; the value by JSON. */
    async eval(expression, { timeoutMs = 120000 } = {}) {
      // the time limit's timer is let go once the page answers: a timer left waiting kept a finished run's process alive
      let timer
      const r = await Promise.race([send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }), new Promise((res) => { timer = setTimeout(() => res({ timeout: true }), timeoutMs) })])
      clearTimeout(timer)
      if (r.timeout) throw new Error(`the page took more than ${Math.round(timeoutMs / 1000)} s: ${expression.slice(0, 80)}`)
      if (r.exceptionDetails) throw new Error(String((r.exceptionDetails.exception || {}).description || r.exceptionDetails.text).split('\n').slice(0, 3).join(' | '))
      return r.result.value
    },
    /** Navigates and waits for the load event. */
    async go(url, { timeoutMs = 60000 } = {}) {
      const loaded = new Promise((res) => { const h = (d) => { if (d.method === 'Page.loadEventFired') { handlers.splice(handlers.indexOf(h), 1); res() } }; handlers.push(h) })
      await send('Page.navigate', { url })
      let timer
      await Promise.race([loaded, new Promise((res) => { timer = setTimeout(res, timeoutMs) })])
      clearTimeout(timer)
    },
    /** Polls an expression until it is truthy; its value, or null on timeout. */
    async until(expression, { timeoutMs = 60000, every = 400 } = {}) {
      const end = Date.now() + timeoutMs
      while (Date.now() < end) { try { const v = await page.eval(expression, { timeoutMs: 10000 }); if (v) return v } catch {} await sleep(every) }
      return null
    },
    async shot(file) { const s = await send('Page.captureScreenshot', { format: 'png' }); mkdirSync(path.dirname(file), { recursive: true }); writeFileSync(file, Buffer.from(s.data, 'base64')); return file },
    async close() { try { ws.close() } catch {} proc.kill('SIGKILL'); await sleep(200) },
  }
  return page
}

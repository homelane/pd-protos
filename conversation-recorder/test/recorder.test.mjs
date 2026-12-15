// Conversation Recorder: deterministic regression suite (no Claude, no network, no audio).
// Static checks on the single HTML file, then the real page in this Mac's headless Chrome (tools/release/chrome.mjs)
// with a fake clock so the 30 s resend, the 0.9 s fetch and the timer run instantly. Behaviour asserted comes from SPEC.html.
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { launch, hasChrome } from '../../tools/release/chrome.mjs'

const here = path.dirname(fileURLToPath(import.meta.url))
const FILE = process.env.RECORDER_FILE || path.join(here, '..', 'ConversationRecorder-prototype.html') // RECORDER_FILE: point at a broken temp copy to prove the tests can fail
const html = readFileSync(FILE, 'utf8')
const script = html.slice(html.lastIndexOf('<script>'), html.lastIndexOf('</script>'))

test('static: one self-contained file, nothing sent anywhere, no audio captured', () => {
  assert.equal((html.match(/<script/g) || []).length, 1, 'exactly one inline script')
  assert.ok(!/<script[^>]+src=/i.test(html), 'no external script')
  for (const api of ['fetch(', 'XMLHttpRequest', 'sendBeacon', 'WebSocket', 'EventSource', 'getUserMedia', 'MediaRecorder', 'localStorage', 'sessionStorage'])
    assert.ok(!script.includes(api), `script must not use ${api}`)
  const hrefs = [...html.matchAll(/(?:href|src)="(https?:[^"]+)"/g)].map((m) => new URL(m[1]).host)
  for (const h of hrefs) assert.ok(/^fonts\.(googleapis|gstatic)\.com$/.test(h), `only Google Fonts may be loaded, found ${h}`)
})

test('static: demo constants match the story (OTP 1234, 3 tries) and meeting types', () => {
  assert.match(script, /DEMO_OTP = '1234'/)
  assert.match(script, /MAX_ATTEMPTS = 3/)
  const sel = html.match(/<select id="mtype"[\s\S]*?<\/select>/)[0]
  const opts = [...sel.matchAll(/<option([^>]*)>([^<]*)<\/option>/g)].filter((m) => !/disabled/.test(m[1]))
  assert.equal(opts.length, 9, '8 meeting types plus Other')
  assert.equal(opts.at(-1)[2], 'Other')
  assert.match(sel, /required/)
})

let chrome, page, dir
const skip = !hasChrome() && 'Google Chrome not installed'
const FAKE_CLOCK = `(()=>{const real=window.setTimeout.bind(window);let now=0,id=0,q=[];
window.setTimeout=(f,ms)=>{q.push({id:++id,at:now+(ms||0),f,every:0});return id};
window.setInterval=(f,ms)=>{q.push({id:++id,at:now+ms,f,every:ms});return id};
window.clearInterval=window.clearTimeout=(i)=>{q=q.filter(x=>x.id!==i)};
window.__tick=async(ms)=>{const end=now+ms;for(;;){q.sort((a,b)=>a.at-b.at);const n=q[0];if(!n||n.at>end)break;now=n.at;if(n.every)n.at+=n.every;else q.shift();n.f();await new Promise(r=>real(r,0))}now=end;await new Promise(r=>real(r,0))};return 1})()`
const $e = (js) => page.eval(js)
const fresh = async () => { await page.go(pathToFileURL(FILE).href); await $e(FAKE_CLOCK) }
const typePhone = (v) => $e(`(()=>{const p=document.querySelector('#phone');p.value=${JSON.stringify(v)};p.dispatchEvent(new Event('input',{bubbles:true}));return p.value})()`)
const submit = (sel) => $e(`document.querySelector('${sel}').dispatchEvent(new Event('submit',{cancelable:true,bubbles:true}))`)
const text = (sel) => $e(`document.querySelector('${sel}').textContent.trim()`)
const hidden = (sel) => $e(`document.querySelector('${sel}').hidden`)
const tick = (ms) => $e(`__tick(${ms})`)
const enterOtp = (code) => $e(`(()=>{document.querySelectorAll('#otp input').forEach((i,k)=>{i.value=${JSON.stringify(code)}[k]||''});return 1})()`)
const stepNow = () => $e(`[...document.querySelectorAll('.screen')].filter(s=>!s.hidden).map(s=>s.id).join()`)
async function toDetails(number) {
  await fresh(); await typePhone(number); await submit('#s-verify'); await enterOtp('1234'); await submit('#s-verify'); await tick(450); await tick(900)
}

before(async () => {
  if (skip) return
  dir = mkdtempSync(path.join(tmpdir(), 'recorder-test-'))
  chrome = await launch({ profile: dir, width: 480, height: 900 })
  page = chrome
})
after(async () => { if (page) await page.close(); if (dir) rmSync(dir, { recursive: true, force: true }) })

test('verify: number is spaced as typed and checked for 10 digits starting 6 to 9', { skip }, async () => {
  await fresh()
  assert.equal(await typePhone('9000012345'), '90000 12345')
  assert.equal(await typePhone('+91 90000 12345'), '90000 12345', '+91 prefix is dropped')
  for (const bad of ['12345', '5123456789', '90000 1234']) {
    await fresh(); await typePhone(bad); await submit('#s-verify')
    assert.equal(await hidden('#phone-err'), false, `error shown for ${bad}`)
    assert.match(await text('#phone-err'), /valid 10-digit mobile number/)
    assert.equal(await hidden('#otp-block'), true, 'no OTP box for a bad number')
  }
  await fresh(); await typePhone('9000056780'); await submit('#s-verify')
  assert.equal(await hidden('#phone-err'), true)
  assert.equal(await hidden('#otp-block'), false)
  assert.equal(await text('#primary'), 'Verify and continue')
})

test('verify: four OTP boxes, auto-advance, paste, demo code, Change number', { skip }, async () => {
  await fresh(); await typePhone('9000012345'); await submit('#s-verify')
  assert.equal(await $e(`document.querySelectorAll('#otp input').length`), 4)
  // auto-advance and non-digits dropped
  await $e(`(()=>{const i=document.querySelectorAll('#otp input');i[0].focus();i[0].value='x7';i[0].dispatchEvent(new Event('input'))})()`)
  assert.equal(await $e(`document.querySelector('#otp-1').value`), '7')
  assert.equal(await $e(`document.activeElement.id`), 'otp-2')
  // paste
  await $e(`(()=>{const dt=new DataTransfer();dt.setData('text','4 8-12 99');const e=new ClipboardEvent('paste',{clipboardData:dt,bubbles:true,cancelable:true});document.querySelector('#otp-1').dispatchEvent(e)})()`)
  assert.equal(await $e(`[...document.querySelectorAll('#otp input')].map(i=>i.value).join('')`), '4812')
  // demo code
  await $e(`document.querySelector('#fill-demo').click()`)
  assert.equal(await $e(`[...document.querySelectorAll('#otp input')].map(i=>i.value).join('')`), '1234')
  // Change number unlocks the field
  await $e(`document.querySelector('#change').click()`)
  assert.equal(await $e(`document.querySelector('#phone').readOnly`), false)
  assert.equal(await hidden('#otp-block'), true)
  assert.equal(await text('#primary'), 'Send OTP')
})

test('verify: incomplete code asks for 4 digits; 3 wrong tries lock Verify until Resend', { skip }, async () => {
  await fresh(); await typePhone('9000012345'); await submit('#s-verify')
  await enterOtp('12'); await submit('#s-verify')
  assert.match(await text('#otp-err'), /Enter all 4 digits/)
  await enterOtp('9999'); await submit('#s-verify')
  assert.match(await text('#otp-err'), /Incorrect OTP\. 2 attempts left/)
  await enterOtp('9999'); await submit('#s-verify')
  assert.match(await text('#otp-err'), /Incorrect OTP\. 1 attempt left\./)
  await enterOtp('9999'); await submit('#s-verify')
  assert.match(await text('#otp-err'), /Too many attempts/)
  assert.equal(await $e(`document.querySelector('#primary').disabled`), true)
  assert.equal(await $e(`document.querySelector('#resend').disabled`), false, 'Resend open after lockout')
  // even the right code is refused until Resend
  await $e(`document.querySelector('#resend').click()`)
  assert.equal(await $e(`document.querySelector('#primary').disabled`), false)
  assert.equal(await hidden('#otp-err'), true)
  await enterOtp('1234'); await submit('#s-verify'); await tick(450)
  assert.equal(await stepNow(), 's-details')
})

test('verify: Resend is held for 30 seconds', { skip }, async () => {
  await fresh(); await typePhone('9000012345'); await submit('#s-verify')
  assert.equal(await $e(`document.querySelector('#resend').disabled`), true)
  assert.equal(await text('#resend'), 'Resend OTP in 0:30')
  await tick(10000)
  assert.equal(await text('#resend'), 'Resend OTP in 0:20')
  await tick(19000)
  assert.equal(await $e(`document.querySelector('#resend').disabled`), true, 'still held at 29 s')
  await tick(1000)
  assert.equal(await $e(`document.querySelector('#resend').disabled`), false)
  assert.equal(await text('#resend'), 'Resend OTP')
})

test('salesforce: the demo number is an existing customer with IDs, stage and owner', { skip }, async () => {
  await toDetails('90000 12345')
  assert.equal(await stepNow(), 's-details')
  const c = await text('#cust')
  assert.match(c, /Existing customer/)
  for (const s of ['Ananya Iyer', 'Bengaluru', 'HLC-10482736', '00Q5j00000Kx3aB', 'Meeting scheduled', 'You']) assert.ok(c.includes(s), `${s} shown`)
  assert.equal(await hidden('#device-set'), false, 'NeoSapien offered when paired')
  assert.equal(await $e(`document.querySelector('#dev-phone').checked`), true, 'phone is the default')
  assert.match(await text('#device-set'), /NeoSapien/)
})

test('salesforce: a new number creates a customer and lead (stage New) and is found on the second try', { skip }, async () => {
  await toDetails('9000056780')
  const c = await text('#cust')
  assert.match(c, /New lead created/)
  assert.match(c, /HLC-\d{8}/)
  assert.match(c, /00Q5j[A-Za-z0-9]{10}/)
  assert.match(c, /Lead stageNew/)
  assert.equal(await $e(`!!document.querySelector('#cust-name')`), true, 'a name field asks for the name')
  assert.equal(await hidden('#device-set'), true, 'no NeoSapien for a new number')
  const ids = await $e(`[...document.querySelectorAll('#cust dd')].map(d=>d.textContent)`)
  // same page, same number again: an existing customer with the same IDs
  await $e(`(()=>{document.querySelector('#mtype').value='Booking';document.querySelector('#mtype').dispatchEvent(new Event('change'));document.querySelector('#cust-name').value='  Test Person  ';})()`)
  await submit('#s-details'); await tick(1000)
  await $e(`document.querySelector('#stop').click()`); await tick(4000)
  await $e(`document.querySelector('#new-conv').click()`)
  await typePhone('9000056780'); await submit('#s-verify'); await enterOtp('1234'); await submit('#s-verify'); await tick(450); await tick(900)
  const c2 = await text('#cust')
  assert.match(c2, /Existing customer/)
  assert.ok(c2.includes('Test Person'), 'the name entered is kept')
  assert.deepEqual(await $e(`[...document.querySelectorAll('#cust dd')].map(d=>d.textContent)`), ids)
})

test('details: meeting type is required; Other asks for a description', { skip }, async () => {
  await toDetails('90000 12345')
  await submit('#s-details')
  assert.match(await text('#mtype-err'), /Select a meeting type/)
  assert.equal(await stepNow(), 's-details')
  assert.equal(await hidden('#other-wrap'), true)
  await $e(`(()=>{const m=document.querySelector('#mtype');m.value='other';m.dispatchEvent(new Event('change'))})()`)
  assert.equal(await hidden('#other-wrap'), false)
  await submit('#s-details')
  assert.match(await text('#other-err'), /Describe the meeting/)
  assert.equal(await stepNow(), 's-details')
  await $e(`(()=>{const d=document.querySelector('#other-desc');d.value='   ';d.dispatchEvent(new Event('input'))})()`)
  await submit('#s-details')
  assert.match(await text('#other-err'), /Describe the meeting/, 'blank spaces are not a description')
  await $e(`(()=>{const d=document.querySelector('#other-desc');d.value='Warranty walkthrough';d.dispatchEvent(new Event('input'))})()`)
  await submit('#s-details')
  assert.equal(await stepNow(), 's-record')
  assert.match(await text('#rec-tag'), /Other: Warranty walkthrough/)
})

test('record: tag, timer, Pause and Resume, Stop and save to Saved summary (phone)', { skip }, async () => {
  await toDetails('90000 12345')
  await $e(`(()=>{const m=document.querySelector('#mtype');m.value='Quote discussion';m.dispatchEvent(new Event('change'))})()`)
  await submit('#s-details')
  assert.equal(await stepNow(), 's-record')
  const tag = await text('#rec-tag')
  assert.ok(tag.includes('Ananya Iyer') && tag.includes('Quote discussion') && tag.includes('00Q5j00000Kx3aB'))
  assert.equal(await text('#rec-state-text'), 'Recording on this phone')
  assert.equal(await text('#timer'), '00:00')
  await tick(5000)
  assert.equal(await text('#timer'), '00:05')
  await $e(`document.querySelector('#pause').click()`)
  assert.equal(await text('#pause'), 'Resume')
  assert.equal(await text('#rec-state-text'), 'Paused on this phone')
  await tick(10000)
  assert.equal(await text('#timer'), '00:05', 'timer holds while paused')
  await $e(`document.querySelector('#pause').click()`)
  assert.equal(await text('#pause'), 'Pause')
  await tick(2000)
  assert.equal(await text('#timer'), '00:07')
  await $e(`document.querySelector('#stop').click()`)
  assert.equal(await stepNow(), 's-saved')
  assert.equal(await text('#saved-title'), 'Saving')
  await tick(600)
  assert.match(await text('#up-text'), /^Uploading \d+%$/)
  await tick(4000)
  assert.equal(await text('#saved-title'), 'Saved')
  assert.equal(await text('#up-text'), 'Tagged to the lead in Salesforce')
  const s = await text('#summary')
  for (const v of ['Ananya Iyer', 'HLC-10482736', '00Q5j00000Kx3aB', 'Quote discussion', 'This phone', '00:07']) assert.ok(s.includes(v), `summary has ${v}`)
})

test('record: NeoSapien path shows a sync step first and says NeoSapien', { skip }, async () => {
  await toDetails('90000 12345')
  await $e(`(()=>{const m=document.querySelector('#mtype');m.value='Booking';m.dispatchEvent(new Event('change'));const r=document.querySelector('#dev-neo');r.checked=true;r.dispatchEvent(new Event('change'))})()`)
  await submit('#s-details')
  assert.equal(await text('#rec-state-text'), 'Recording on NeoSapien')
  await tick(1000)
  await $e(`document.querySelector('#stop').click()`)
  assert.equal(await text('#up-text'), 'Syncing from NeoSapien')
  await tick(1300); await tick(5000)
  assert.equal(await text('#up-text'), 'Tagged to the lead in Salesforce')
  assert.match(await text('#summary'), /Recorded onNeoSapien/)
})

test('saved: a stop with no time still records at least 1 second; Start a new conversation resets everything', { skip }, async () => {
  await toDetails('90000 12345')
  await $e(`(()=>{const m=document.querySelector('#mtype');m.value='Follow-up';m.dispatchEvent(new Event('change'))})()`)
  await submit('#s-details'); await $e(`document.querySelector('#stop').click()`)
  assert.match(await text('#summary'), /Duration00:01/)
  await tick(5000)
  await $e(`document.querySelector('#new-conv').click()`)
  assert.equal(await stepNow(), 's-verify')
  assert.equal(await $e(`document.querySelector('#phone').value`), '')
  assert.equal(await hidden('#otp-block'), true)
  assert.equal(await text('#primary'), 'Send OTP')
})

test('app: stepper marks done and current, aria-current follows, each screen title takes focus', { skip }, async () => {
  await fresh()
  assert.equal(await $e(`document.querySelector('#stepper li.current').dataset.step`), 'verify')
  await toDetails('90000 12345')
  assert.equal(await $e(`document.querySelector('#stepper li.current').dataset.step`), 'details')
  assert.equal(await $e(`document.querySelector('#stepper li.done').dataset.step`), 'verify')
  assert.equal(await $e(`document.querySelector('#stepper li[aria-current]').dataset.step`), 'details')
  assert.equal(await $e(`document.activeElement.matches('#s-details h1')`), true)
  assert.equal(await $e(`document.querySelectorAll('#stepper li[aria-current]').length`), 1)
  assert.equal(await $e(`[...document.querySelectorAll('.error')].every(e=>e.getAttribute('role')==='alert')`), true, 'errors read aloud')
})

test('app: a late timer from an abandoned run cannot move the user on (Change number during Verify)', { skip }, async () => {
  await fresh(); await typePhone('9000012345'); await submit('#s-verify'); await enterOtp('1234'); await submit('#s-verify')
  await $e(`document.querySelector('#change').click()`)
  await tick(5000)
  assert.equal(await stepNow(), 's-verify')
})

test('page throws no errors during a whole run', { skip }, async () => {
  assert.deepEqual(page.errors.filter((e) => !/fonts\.g|ERR_|Failed to load resource/.test(e)), [])
})

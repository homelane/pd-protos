// Builds docs/FLOW.html: what Customer 360 is and what to build, for an engineer. One page, HomeLane's design system.
//   node scripts/build-flow.mjs
import { writeFileSync, existsSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
const here = path.dirname(fileURLToPath(import.meta.url))
const storeFile = path.join(here, '..', '.data', 'store.json')
let N = { customers: 2461, deep: 1080, convos: 8900 }
if (existsSync(storeFile)) {
  const s = JSON.parse(readFileSync(storeFile, 'utf8'))
  N = { customers: s.customers.length, deep: s.customers.filter((c) => c.level === 'deep').length, convos: s.customers.reduce((a, c) => a + c.convos.length, 0) }
}
const nf = (n) => n.toLocaleString('en-IN')
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;')

// ---- the picture, left to right
const box = (x, y, w, h, cls, title, lines = [], o = {}) => `<g class="bx ${cls}${o.dashed ? ' dashed' : ''}">
  <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="10"/>
  <text class="bt" x="${x + 16}" y="${y + 28}">${esc(title)}</text>
  ${lines.map((l, i) => `<text class="bs" x="${x + 16}" y="${y + 52 + i * 20}">${esc(l)}</text>`).join('\n  ')}
  ${o.tag ? `<text class="tg" x="${x + 16}" y="${y + h - 14}">${esc(o.tag)}</text>` : ''}
</g>`
const head = (x, t) => `<text class="ch" x="${x}" y="28">${esc(t)}</text>`
const arrow = (x1, y1, x2, y2) => `<path class="ar" d="M${x1} ${y1} L${x2} ${y2}" marker-end="url(#ah)"/>`
const line = (x1, y1, x2, y2) => `<path class="ln" d="M${x1} ${y1} L${x2} ${y2}"/>`
const svg = `<svg viewBox="0 0 1200 400" role="img" aria-label="Conversations flow into a log, Claude writes episodes and personas, an access rule decides who sees what, three screens" class="dia">
<defs><marker id="ah" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M1 1 L9 5 L1 9" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
${head(16, 'CONVERSATIONS')}${head(256, 'LOG')}${head(492, 'CLAUDE WRITES')}${head(752, 'ACCESS RULE')}${head(996, 'SCREENS')}
${box(16, 50, 192, 76, 'k-src', 'Calls and visits', ['Recorded, transcribed'])}
${box(16, 142, 192, 76, 'k-src', 'WhatsApp and app chat', ['Customer, team, assistant'])}
${box(16, 234, 192, 76, 'k-src', 'Design and site notes', ['Sessions, check-ins'])}
${line(228, 88, 228, 272)}${line(208, 88, 228, 88)}${line(208, 180, 228, 180)}${line(208, 272, 228, 272)}${arrow(228, 180, 256, 180)}
${box(256, 114, 200, 132, 'k-log', 'Conversation log', ['Every conversation,', 'matched to one customer,', 'kept as said'])}
${line(456, 180, 474, 180)}${line(474, 100, 474, 270)}${arrow(474, 100, 492, 100)}${arrow(474, 270, 492, 270)}
${box(492, 50, 232, 128, 'k-ai', 'Episode', ['One per conversation:', 'summary, wants, worries,', 'decisions, promises, mood'], { tag: 'EVERY CUSTOMER' })}
${box(492, 218, 232, 128, 'k-ai', 'Persona', ['Built from the episodes:', 'headline, how to talk to them,', 'what to watch for'], { dashed: true, tag: 'ONCE INTENT IS SHOWN' })}
${arrow(608, 178, 608, 218)}
${line(724, 114, 736, 114)}${line(724, 282, 736, 282)}${line(736, 114, 736, 198)}${line(736, 282, 736, 198)}${arrow(736, 198, 752, 198)}
${box(752, 98, 212, 200, 'k-acc strong', 'Two rules', ['1. Which customers:', '   yours, or everyone', '2. How much:', '   everything, or insight', '   without conversations', '   and contact'])}
${line(964, 198, 980, 198)}${line(980, 88, 980, 308)}${arrow(980, 88, 996, 88)}${arrow(980, 198, 996, 198)}${arrow(980, 308, 996, 308)}
${box(996, 50, 188, 76, 'k-ui', 'Customer profile', ['Persona, memory, talks'])}
${box(996, 160, 188, 76, 'k-ui', 'Ask', ['Questions, with sources'])}
${box(996, 270, 188, 76, 'k-ui', 'Overview', ['The book at a glance'])}
<text class="lg" x="16" y="382">Solid box: built for every customer. Dashed box: built only when a customer has shown intent. Heavy outline: where the access rules live.</text>
</svg>`

const DATA = [
  ['Customer', 'id (Ben-T-…), city, config, budgetLakh, stage, createdAt, team {sales, designer, pm}, contact.phone, level (basic or deep)', 'The order\'s customer, site and stakeholders'],
  ['Conversation', 'eid, at, title, channel, minutes, with[], mood, lines[{side, who, text}]', 'transcripts, messages and contacts, grouped by day for chat'],
  ['Episode', 'eid, when, channel, title, with[], summary, customerSaid[], wants[], worries[], facts[], decided[], promises[{what, name, by, kept}], aboutPeople[], mood. One per conversation', 'The episodes in Homebook\'s memory model'],
  ['Persona', 'headline, household, budget, style, mustHave[], avoid[], howToTalk[], watchFor[], reach, updatedAt, tags[{label, group}]. Only for customers who showed intent', 'The order\'s persona'],
  ['Staff', 'id, name, role (sales_champ, designer, project_manager, leader, admin), city', 'Homebook\'s stakeholders'],
]
const API = [
  ['POST /api/session', 'Sign in as a person; returns a token. A real build uses the company login'],
  ['GET /api/customers', 'The list, with search and filters: stage, persona built, needs a look. Cut to the person\'s customers'],
  ['GET /api/customers/:id', 'One customer: persona, episodes, conversations. 403 if not in the person\'s view, the same answer whether it exists or not'],
  ['GET /api/overview', 'The numbers for exactly the customers the person may see'],
  ['POST /api/ask', 'A question, optionally about one customer. Returns the answer and its sources'],
]
const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Customer 360 flow</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Lato:ital,wght@0,300;0,400;0,700;0,900;1,400&display=swap" rel="stylesheet">
<style>
:root { --crimson:#E71C24; --royal:#284180; --curious:#3777B6; --summer:#8CC0E5; --grey:#646363; --black:#000; --warm:#FAF9F5; --tint:#EAF4FB; --line:#E5E5E5; --font:'Lato', Arial, Helvetica, sans-serif; }
* { box-sizing: border-box; }
body { margin: 0; background: var(--warm); color: var(--black); font: 400 16px/1.5 var(--font); }
main { max-width: 1120px; margin: 0 auto; padding: 48px 32px 96px; }
.kicker { color: var(--grey); font-size: 12px; font-weight: 700; letter-spacing: .08em; text-transform: uppercase; }
h1 { font-size: 40px; line-height: 1.1; font-weight: 900; color: var(--crimson); margin: 12px 0 16px; max-width: 20ch; text-wrap: balance; }
h2 { font-size: 24px; font-weight: 700; color: var(--royal); margin: 64px 0 8px; }
h3 { font-size: 16px; font-weight: 700; color: var(--royal); margin: 0 0 8px; }
.lede { max-width: 64ch; font-size: 18px; }
.sub { color: var(--grey); max-width: 72ch; margin: 0 0 24px; }
.stats { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 16px; margin-top: 32px; }
.stat { background: #fff; border: 1px solid var(--line); border-top: 3px solid var(--royal); border-radius: 12px; padding: 16px 20px; }
.stat b { display: block; font-size: 32px; line-height: 1.2; color: var(--royal); font-variant-numeric: tabular-nums; }
.stat span { color: var(--grey); font-size: 14px; }
.panel { background: #fff; border: 1px solid var(--line); border-radius: 12px; padding: 20px; overflow-x: auto; box-shadow: 0 1px 3px rgba(0,0,0,.05), 0 1px 2px rgba(0,0,0,.04); }
.dia { width: 100%; min-width: 960px; height: auto; display: block; color: var(--grey); font-family: var(--font); }
.dia .bx rect { fill: var(--tint); stroke: var(--k); stroke-width: 1.4; }
.dia .bx.strong rect { stroke-width: 2.6; fill: #fff; }
.dia .bx.dashed rect { stroke-dasharray: 6 5; fill: #fff; }
.dia .bt { font: 700 15px var(--font); fill: var(--black); }
.dia .bs { font: 400 13px var(--font); fill: var(--grey); white-space: pre; }
.dia .tg { font: 700 11px var(--font); fill: var(--k); letter-spacing: .07em; }
.dia .ch { font: 700 12px var(--font); fill: var(--grey); letter-spacing: .09em; }
.dia .lg { font: 400 13px var(--font); fill: var(--grey); }
.dia .ar, .dia .ln { fill: none; stroke: currentColor; stroke-width: 1.6; stroke-linecap: round; }
.k-src { --k: var(--curious); } .k-log { --k: var(--royal); } .k-ai { --k: var(--royal); } .k-acc { --k: var(--crimson); } .k-ui { --k: var(--curious); }
table { width: 100%; border-collapse: collapse; font-size: 14px; }
th { background: var(--royal); color: #fff; text-align: left; font-weight: 700; padding: 12px 16px; font-size: 14px; }
td { padding: 12px 16px; border-bottom: 1px solid var(--line); vertical-align: top; }
td:first-child { font-weight: 700; white-space: nowrap; }
td.yes { color: var(--royal); font-weight: 700; } td.no { color: var(--grey); }
.tbl { background: #fff; border: 1px solid var(--line); border-radius: 12px; overflow: hidden; overflow-x: auto; }
.jobs { display: grid; grid-template-columns: repeat(auto-fit, minmax(320px, 1fr)); gap: 16px; }
.job { background: #fff; border: 1px solid var(--line); border-radius: 12px; padding: 20px; }
.job ol { margin: 8px 0 0; padding-left: 20px; } .job li { margin-bottom: 8px; }
.job .rule { margin-top: 12px; font-size: 14px; color: var(--grey); }
ul.plain { margin: 8px 0 0; padding-left: 20px; } ul.plain li { margin-bottom: 8px; }
code { font: 14px ui-monospace, "SF Mono", Menlo, monospace; background: var(--tint); padding: 1px 6px; border-radius: 4px; }
footer { margin-top: 64px; color: var(--grey); font-size: 14px; }
</style>
</head>
<body>
<main>
<div class="kicker">Customer 360 · PD's side project, not a HomeLane system</div>
<h1>Everything we know about a customer, for the person who needs it</h1>
<p class="lede">Log every conversation with every customer. Remember each one as an episode. Build a persona for the customers who show intent. Show each person only the customers they manage, and let leaders ask across everyone.</p>
<div class="stats">
  <div class="stat"><b>~3,000</b><span>new customer profiles a month, each with a log and episodes</span></div>
  <div class="stat"><b>~1,000</b><span>of them get a persona each month</span></div>
  <div class="stat"><b>${nf(N.customers)}</b><span>customers in the prototype, ${nf(N.deep)} with a persona, ${nf(N.convos)} conversations</span></div>
</div>

<h2>The picture</h2>
<p class="sub">Conversations go into one log. Claude turns the log into episodes for everyone and a persona for some. Two access rules sit in front of every screen.</p>
<div class="panel">${svg}</div>

<h2>The data</h2>
<p class="sub">Five things to store. Everything on screen is one of these.</p>
<div class="tbl"><table>
  <thead><tr><th>Thing</th><th>What it holds</th><th>In Homebook</th></tr></thead>
  <tbody>${DATA.map(([a, b, c]) => `<tr><td>${esc(a)}</td><td>${esc(b)}</td><td>${esc(c)}</td></tr>`).join('')}</tbody>
</table></div>

<h2>Who sees what</h2>
<p class="sub">Two rules, decided on the server before anything is read or searched. A screen never hides what the server did not already hold back.</p>
<div class="tbl"><table>
  <thead><tr><th></th><th>Which customers</th><th>How much</th></tr></thead>
  <tbody>
    <tr><td>Sales champ, designer, project manager</td><td>Only the ones assigned to them</td><td>Everything: persona, episodes, conversations, contact</td></tr>
    <tr><td>Central function (leaders)</td><td>Everyone</td><td>Insight: persona and episodes. No conversations, no contact</td></tr>
    <tr><td>Admin</td><td>Everyone</td><td>Everything</td></tr>
  </tbody>
</table></div>

<h2>Three jobs</h2>
<div class="jobs">
  <div class="job"><h3>Log</h3>
    <ol><li>A conversation ends: a call, a visit, a chat day.</li><li>Match it to one customer ID.</li><li>Store the lines as said, in order.</li></ol></div>
  <div class="job"><h3>Remember</h3>
    <ol><li>Claude writes one episode per conversation from its lines.</li><li>When the customer has visited a studio or had 3 conversations, Claude builds the persona from all their episodes.</li><li>After each new conversation, the episode is added and the persona refreshed.</li></ol>
    <p class="rule">Persona tags come from a fixed list, so leaders can count them.</p></div>
  <div class="job"><h3>Ask</h3>
    <ol><li>Work out the asker's customers and what they may read.</li><li>Read filters from the question: a customer ID, a city, a stage, a time window.</li><li>Find the best records inside that scope.</li><li>Count the customers affected, for "how many" and "most common".</li><li>Claude answers from those records only, with a source number on each claim.</li></ol>
    <p class="rule">A customer ID outside the asker's view is refused, with nothing said about it.</p></div>
</div>

<h2>The API</h2>
<div class="tbl"><table>
  <thead><tr><th>Call</th><th>What it does</th></tr></thead>
  <tbody>${API.map(([a, b]) => `<tr><td><code>${esc(a)}</code></td><td>${esc(b)}</td></tr>`).join('')}</tbody>
</table></div>

<h2>Assumed, and to decide</h2>
<ul class="plain">
  <li>The rule for a persona: a studio visit, or 3 conversations. Assumed here.</li>
  <li>Leaders see insight but not conversations or contact. Assumed here.</li>
  <li>Consent, how long conversations are kept, and erase on request, before any real customer data. India's data protection law applies and needs legal review. Access logging usually comes with that.</li>
  <li>Which system says who manages which customer, and how access moves when a customer goes from sales to design to project management.</li>
  <li>Whether a person reviews a persona before the frontline sees it.</li>
</ul>
<p class="sub" style="margin-top:16px">In the prototype the customers are synthetic, sign-in is a picker, episodes and personas are written from a text bank, and search is keyword ranking. A live build has Claude read real conversations and adds embeddings.</p>
<footer>Customer 360 · prototype, ${new Date().toISOString().slice(0, 10)} · synthetic customers, Ben-T numbers, no names. Run it with <code>npm start</code> in Customer 360 Alterego.</footer>
</main>
</body>
</html>
`
writeFileSync(path.join(here, '..', 'docs', 'FLOW.html'), html)
console.log('docs/FLOW.html', Math.round(html.length / 1024), 'KB')

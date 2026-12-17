import React from 'react'
import { renderToString } from 'react-dom/server'
import { initDb } from '../src/lib/api.js'
import { scopeFor } from '../src/lib/scope.js'
import { Planning } from '../src/views/Planning.jsx'
import { Homes } from '../src/views/Homes.jsx'
initDb()
for (const [persona, tab] of [['control_tower', 'verify'], ['hds', 'verify'], ['leadership', 'factories'], ['leadership', 'vendors'], ['control_tower', 'factories:bommasandra']]) {
  const [t, extra] = tab.split(':')
  const scope = scopeFor(persona, 'homelane')
  const html = renderToString(React.createElement(Planning, { scope, query: { tab: t, factory: extra || null } }))
  const text = html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')
  console.log(`${persona}/${tab}: ${html.length} chars ·`, text.slice(0, 260))
}
const html = renderToString(React.createElement(Homes, { scope: scopeFor('leadership', 'homelane'), query: { factory: 'Chakan Unit', status: 'all' }, narrow: false }))
console.log('homes factory filter:', html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').match(/Factory: [^×]*/) || 'no chip', html.length, 'chars')

// the cut list and margin, on a booked home of the seed
{
  const { CutList } = await import('../src/views/CutList.jsx')
  const { getOrderSync } = await import('../src/lib/api.js')
  const s = getOrderSync('Ben-T-3031000004')
  const html = renderToString(React.createElement(CutList, { s }))
  const text = html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')
  if (!/sheets/.test(text) || !/Gross margin/.test(text)) throw new Error('cut list did not render: ' + text.slice(0, 200))
  console.log(`cut list: ${html.length} chars ·`, text.slice(0, 260))
}

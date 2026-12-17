#!/usr/bin/env node
// The model check, headless: build the book from the ledger and run every assertion. Exit 1 on any failure.
import { readFileSync } from 'node:fs'
import { buildBook, runAssertions } from '../src/model/selfcheck.js'
// Timeline's planner, as the customer app bundles it, for the outlook's assertions
const TL = new URL('../../../Timeline Alterego/server/', import.meta.url)
const planner = {
  ...(await import(new URL('src/schedule/plan.js', TL))),
  ...(await import(new URL('src/roster/map.js', TL))),
  ...(await import(new URL('src/roster/context.js', TL))),
  rulebook: JSON.parse(readFileSync(new URL('data/rulebook.json', TL))),
  assumptions: JSON.parse(readFileSync(new URL('data/assumptions.default.json', TL))),
}
const t0 = Date.now()
const { book } = buildBook()
const A = runAssertions(book, { planner })
const failed = A.filter((a) => !a.ok)
for (const a of failed) console.log(`FAIL  ${a.name}  got: ${JSON.stringify(a.got)}`)
console.log(`${A.length - failed.length} of ${A.length} assertions pass · ${book.orders.length} homes · ${((Date.now() - t0) / 1000).toFixed(1)}s`)
process.exit(failed.length ? 1 : 0)

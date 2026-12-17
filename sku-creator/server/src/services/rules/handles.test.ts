// The handle range (PD, 26 Oct 2026: "Handles are a very extensive part of our work, and we should have a part list.
// Let's pick some company", then "go ahead with Hettich"): each model as its maker's own page states it, nothing guessed.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';

const DIR = path.resolve(import.meta.dirname, '../../../../catalogues');
const files = fs.readdirSync(DIR).filter((f) => /^handles-.+\.json$/.test(f));

test('every handle model carries its maker\'s order number, page, type, size and finish, and no price', () => {
  assert.ok(files.length > 0, 'a handle range in catalogues/');
  for (const f of files) {
    const doc = JSON.parse(fs.readFileSync(path.join(DIR, f), 'utf8'));
    assert.ok(doc.make && doc.source && doc.read, `${f}: its make, source and when it was read`);
    const seen = new Set<string>();
    for (const it of doc.items) {
      const at = `${f} ${it.order_no}`;
      assert.match(it.order_no, /^\d{5,9}$/, `${at}: an order number`);
      assert.ok(!seen.has(it.order_no), `${at}: listed once`); seen.add(it.order_no);
      assert.match(it.url, /^https:\/\/shop\.hettich\.com\/in_EN\//, `${at}: its page on the maker's India shop`);
      assert.ok(['bar', 'knob', 'profile', 'insert'].includes(it.type), `${at}: a type`);
      assert.ok(it.finish && it.model, `${at}: model and finish`);
      assert.ok(it.l_mm > 0, `${at}: its length`);
      if (it.cc_mm != null) assert.ok(it.type === 'profile' || it.cc_mm < it.l_mm, `${at}: holes inside its length`);
      if (it.type === 'bar') assert.ok(it.cc_mm > 0, `${at}: a handle states its centre to centre`);
      assert.equal(it.fits, it.type === 'knob' ? 'knob' : it.type === 'bar' ? (it.cc_mm <= 160 ? 'bar' : 'long') : null, `${at}: what it fits follows its type and size`);
      assert.ok(!('price' in it) && !('mrp' in it) && !('rate' in it), `${at}: no price (the maker's India shop states none)`);
    }
  }
});

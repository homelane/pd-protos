// The deployed build's sign-in (src/gate.mjs): a listed work email and the shared password; checked on every request.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { allowed, token, who } from '../src/gate.mjs';

const c = { password: 'test-pass', emails: new Set(['ben.t@homelane.com']), domains: ['homelane.com', 'designcafe.com'] };
test('only a listed email on a work domain may sign in', () => {
  assert.equal(allowed('Ben.T@homelane.com', c), true);
  assert.equal(allowed('other@homelane.com', c), false);
  assert.equal(allowed('ben.t@gmail.com', { ...c, emails: new Set(['ben.t@gmail.com']) }), false);
});
test('a session holds while signed, unexpired and still on the list', () => {
  const t = token('ben.t@homelane.com', 'test-pass');
  assert.equal(who(t, c), 'ben.t@homelane.com');
  assert.equal(who(t, { ...c, password: 'changed' }), null, 'a new password signs everyone out');
  assert.equal(who(t, { ...c, emails: new Set() }), null, 'taken off the list, shut out at once');
  assert.equal(who(t, c, Date.now() + 13 * 3600_000), null, 'expired after 12 hours');
  assert.equal(who(`${t.split('.')[0]}.forged`, c), null);
});

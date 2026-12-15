// The deployed copy's sign-in (src/gate.mjs): a work email on the access list and the password in force open a session;
// a session holds only while it is signed with the password in force, not ended, and its email still on the list.
import test from 'node:test';
import assert from 'node:assert/strict';
import { token, who, allowed } from '../src/gate.mjs';

const C = (password, list) => ({ password, emails: new Set(list) });
test('only a listed work email, with the password in force, until the session ends', () => {
  const c = C('first-test-value', ['someone@homelane.com', 'other@designcafe.com']);
  assert.ok(allowed('Someone@HomeLane.com ', c.emails), 'case and spaces do not matter');
  assert.ok(!allowed('stranger@homelane.com', c.emails), 'a work email not on the list');
  assert.ok(!allowed('someone@gmail.com', new Set(['someone@gmail.com'])), 'only HomeLane and DesignCafe addresses');
  const t = token('someone@homelane.com', 'first-test-value', 1_000);
  assert.equal(who(t, c, 2_000), 'someone@homelane.com');
  assert.equal(who(t, C('another-test-value', [...c.emails]), 2_000), null, 'changing the password signs everyone out');
  assert.equal(who(t, C('first-test-value', ['other@designcafe.com']), 2_000), null, 'taken off the list, shut out');
  assert.equal(who(t, c, 1_000 + 8 * 86400_000), null, 'a session ends after 7 days');
  assert.equal(who(`${t.slice(0, -1)}x`, c, 2_000), null, 'a changed cookie does not open');
  assert.equal(who(t, C('', [...c.emails]), 2_000), null, 'with no password set nothing opens');
});

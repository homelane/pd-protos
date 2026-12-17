// The guards a prototype job runs under (guard.ts): nothing that is a key, token or address is read; a job stays inside the
// repository; its writes are the files its brief names; its commands are the ones it was allowed, with no shell; its
// pictures are trimmed; and it stops before a call would pass its cap. Offline: nothing here calls the API.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { SECRET, allowedPath, argumentsOk, commandAllowed, commandOk, dropOldImages, globRe, stopFor, within, words } from './guard.ts';

const ROOT = '/Users/someone/Protos/SKU Creator V2';

test('a key, token or address is never read, wherever it sits', () => {
  for (const p of ['.data/token', '.data/pg.url', 'server/.env', 'web/.env.local', 'config/prod.env', 'sku-creator-v2.env',
    '/Users/someone/.protos/claude-work/spend.jsonl', 'certs/server.pem', '/Users/someone/.ssh/id_rsa', 'deploy/credentials.json', 'SKU Creator Alterego/server/.data/service-token']) {
    assert.ok(SECRET.test(p), `${p} is refused`);
  }
});

test('ordinary project files are not mistaken for secrets', () => {
  for (const p of ['packages/geometry/src/mesh.ts', 'designs/sofa-fabrics.json', 'packages/server/src/environment.ts', 'SPEC.html',
    'packages/geometry/src/generators/sofadesigns/fabrics.ts', 'packages/geometry/test/mesh-fingerprints.json']) {
    assert.ok(!SECRET.test(p), `${p} is read`);
  }
});

test('a path is inside the repository only when it is the repository or under it', () => {
  assert.ok(within(ROOT, ROOT));
  assert.ok(within(ROOT, `${ROOT}/packages/geometry/src/mesh.ts`));
  assert.ok(within(ROOT, `${ROOT}/a..b/file.ts`), 'a folder whose name has two dots is inside');
  assert.ok(!within(ROOT, `${ROOT}2/file.ts`), 'a sibling folder whose name starts the same is outside (it passed a prefix test before)');
  assert.ok(!within(ROOT, `${ROOT}/../elsewhere`), 'a path through a parent is outside');
  assert.ok(!within(ROOT, '/Users/someone/Downloads/other'), 'another folder is outside');
});

test('a named path resolves inside the repository, and refuses the outside and the secrets', () => {
  assert.equal(allowedPath(ROOT, `${ROOT}/packages`, '../designs/x.json'), `${ROOT}/designs/x.json`);
  assert.throws(() => allowedPath(ROOT, ROOT, '../../etc/passwd'), /outside the repository/);
  assert.throws(() => allowedPath(ROOT, ROOT, '.data/token'), /not read/);
  assert.throws(() => allowedPath(ROOT, ROOT, 'server/.env'), /not read/);
});

test('a write glob matches within a folder with a star, across folders with two stars', () => {
  const pkg = globRe('packages/*/src/**');
  assert.ok(pkg.test('packages/geometry/src/generators/a.ts'));
  assert.ok(pkg.test('packages/geometry/src/a.ts'));
  assert.ok(!pkg.test('packages/geometry/test/a.ts'), 'another folder is not written');
  assert.ok(!pkg.test('packages/geometry/srcx/a.ts'));
  const any = globRe('src/**/x.ts');
  assert.ok(any.test('src/x.ts'), 'two stars may be no folder');
  assert.ok(any.test('src/a/b/x.ts'));
  assert.ok(!any.test('src/a/xy.ts'));
  assert.ok(globRe('*.ts').test('a.ts') && !globRe('*.ts').test('a/b.ts'));
  assert.ok(globRe('a+b.ts').test('a+b.ts') && !globRe('a+b.ts').test('aab.ts'), 'regular characters are literal');
});

test('a command is split into words, and a shell is refused', () => {
  assert.deepEqual(words('npm test'), ['npm', 'test']);
  assert.deepEqual(words('node --import tsx --test "a b.ts"'), ['node', '--import', 'tsx', '--test', 'a b.ts']);
  assert.deepEqual(words("grep 'a|b' file.ts"), ['grep', 'a|b', 'file.ts'], 'a bar inside quotes is text');
  assert.deepEqual(words('printf ""'), ['printf', ''], 'an empty argument is kept');
  assert.deepEqual(words(''), []);
  for (const c of ['ls; rm -rf x', 'echo $HOME', 'cat a | sh', 'echo `id`', 'x > out', 'npm test && echo', "echo 'unclosed"]) {
    assert.equal(words(c), null, `${c} is refused`);
  }
});

test('only the commands a brief allowed run, with their own arguments', () => {
  const allowed = ['npx tsx', 'npm test'];
  assert.ok(commandAllowed('npx tsx a.ts', allowed));
  assert.ok(commandAllowed('npx tsx', allowed));
  assert.ok(commandAllowed('npm test', allowed));
  assert.ok(!commandAllowed('npx tsxx a', allowed), 'a longer name is another command');
  assert.ok(!commandAllowed('npm install', allowed));
  assert.ok(!commandAllowed('npx', allowed));
});

test('the pictures beyond the latest six are left out, and the text stays', () => {
  const img = { type: 'image', source: { type: 'base64', media_type: 'image/png', data: 'AAAA' } };
  const messages = [0, 1, 2].map((m) => ({ role: 'user', content: [{ type: 'tool_result', tool_use_id: `t${m}`, content: [img, img, img] }] }));
  dropOldImages(messages as never, 6);
  const kinds = messages.flatMap((m) => m.content[0]!.content.map((x: { type: string }) => x.type));
  assert.deepEqual(kinds, ['text', 'text', 'text', 'image', 'image', 'image', 'image', 'image', 'image']);
});

test('a job stops before a call that would pass its cap or its budget', () => {
  assert.equal(stopFor(1, 0, 0.3, 50, 50), null);
  assert.equal(stopFor(49.7, 0, 0.3, 50, 50), null, 'landing exactly on the cap is allowed');
  assert.match(stopFor(49.9, 0, 0.3, 50, 50) ?? '', /cap/);
  assert.match(stopFor(0, 49.9, 0.3, 50, 50) ?? '', /this run/);
});

test('a backup or a sibling copy of a secret is refused too, and so are other tools keys', () => {
  for (const p of ['.data/pg.url.bak', '.data/token.old', '.npmrc', 'home/.netrc', 'deploy/server.key', 'certs/client.p12']) {
    assert.ok(SECRET.test(p), `${p} is refused`);
  }
});

test('a symbolic link cannot reach a secret, or anything outside the repository', () => {
  const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'guard-links-')));
  try {
    const root = path.join(tmp, 'Protos'), outside = path.join(tmp, 'elsewhere');
    fs.mkdirSync(path.join(root, 'designs'), { recursive: true });
    fs.mkdirSync(outside);
    fs.writeFileSync(path.join(outside, 'notes.ts'), 'export {};\n');
    fs.writeFileSync(path.join(outside, '.env'), 'ANTHROPIC_API_KEY=not-a-key\n');
    fs.mkdirSync(path.join(root, '.data'));
    fs.writeFileSync(path.join(root, '.data', 'token'), 'not-a-token\n');
    fs.writeFileSync(path.join(root, 'designs', 'real.ts'), 'export {};\n');
    // a link to a secret inside the repository, a link to a secret outside it, and a link out to an ordinary file
    fs.symlinkSync(path.join(root, '.data', 'token'), path.join(root, 'designs', 'looks-harmless.ts'));
    fs.symlinkSync(path.join(outside, '.env'), path.join(root, 'designs', 'env-link.ts'));
    fs.symlinkSync(path.join(outside, 'notes.ts'), path.join(root, 'designs', 'out.ts'));
    fs.symlinkSync(path.join(root, 'designs', 'real.ts'), path.join(root, 'designs', 'inside.ts'));
    assert.throws(() => allowedPath(root, root, 'designs/looks-harmless.ts'), /not read/, 'a link inside to a secret inside');
    assert.throws(() => allowedPath(root, root, 'designs/env-link.ts'), /outside the repository/, 'a link to a secret outside');
    assert.throws(() => allowedPath(root, root, 'designs/out.ts'), /outside the repository/, 'a link out of the repository');
    assert.equal(allowedPath(root, root, 'designs/inside.ts'), fs.realpathSync(path.join(root, 'designs', 'real.ts')), 'a link inside is followed to its file');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('a command cannot be pointed at a secret or outside through its arguments', () => {
  assert.ok(argumentsOk(ROOT, ROOT, ['--import', 'tsx', '--test', 'packages/geometry/test/mesh.test.ts']), 'the repository\'s own paths');
  assert.ok(argumentsOk(ROOT, ROOT, ['-r', 'key']), 'a word without a slash names nothing');
  assert.ok(!argumentsOk(ROOT, ROOT, ['-r', 'key', '/Users/someone/.protos']), 'a folder of secrets');
  assert.ok(!argumentsOk(ROOT, ROOT, ['x', '../../etc/passwd']), 'a path out of the repository');
  assert.ok(!argumentsOk(ROOT, ROOT, ['--config=/Users/someone/.protos/sku-creator-v2.env']), 'a flag that names a secret');
  assert.ok(!argumentsOk(ROOT, ROOT, ['.data/token']), 'a relative path to a token');
});

test('an interpreter is not run with code from the command line, and a command must name only its own paths', () => {
  const allowed = ['npx tsx', 'npm test'];
  assert.ok(commandOk(ROOT, ROOT, 'npx tsx tools/work/guard.test.ts', allowed, ['npx', 'tsx', 'tools/work/guard.test.ts']));
  const eval1 = 'npx tsx -e "1"';
  assert.ok(!commandOk(ROOT, ROOT, eval1, allowed, ['npx', 'tsx', '-e', '1']), 'an eval flag is refused');
  assert.ok(!commandOk(ROOT, ROOT, 'npx tsx --eval x', allowed, ['npx', 'tsx', '--eval', 'x']));
  assert.ok(!commandOk(ROOT, ROOT, 'npx tsx /Users/someone/.protos/x.ts', allowed, ['npx', 'tsx', '/Users/someone/.protos/x.ts']));
  assert.ok(!commandOk(ROOT, ROOT, 'npm install', allowed, ['npm', 'install']), 'an unlisted command');
});

test('--spent adds up its ledger, and an empty ledger is zero', () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'claude-work-test-'));
  const run = (env: Record<string, string>) => execFileSync(process.execPath, ['--import', 'tsx', path.join(import.meta.dirname, 'work.ts'), '--spent'], { env: { ...process.env, CLAUDE_WORK_HOME: home, ...env }, encoding: 'utf8' });
  try {
    assert.match(run({}), /\$0\.00 of \$50 in 0 calls/);
    const line = (cost: number, tier: string, r: string) => JSON.stringify({ at: 'x', run: r, name: 'n', tier, model: 'm', cost, in: 0, out: 0, cache_read: 0, cache_write: 0 });
    fs.writeFileSync(path.join(home, 'spend.jsonl'), `${line(1.25, 'haiku', 'r1')}\n${line(0.5, 'sonnet', 'r2')}\n${line(0.25, 'haiku', 'r2')}\n`);
    const out = run({});
    assert.match(out, /\$2\.00 of \$50 in 3 calls/);
    assert.match(out, /haiku\s+\$1\.50/);
    assert.match(out, /sonnet\s+\$0\.50/);
  } finally {
    fs.rmSync(home, { recursive: true, force: true });
  }
});

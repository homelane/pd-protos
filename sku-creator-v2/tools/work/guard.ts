// The guards a prototype job runs under (work.ts): what it may read, what it may write, what commands it may run, and when
// it must stop for its cap. Kept apart from the loop so they can be tested without spending anything (guard.test.ts).
import fs from 'node:fs';
import path from 'node:path';
import type Anthropic from '@anthropic-ai/sdk';

/** never read, whatever a brief says: keys, tokens, database addresses, the env files and the keys of other tools (checked
 *  on the real path, after any symbolic link is followed) */
export const SECRET = /\.env(\.[^/]*)?$|\.data\/token|pg\.url|service-token|claude-key|proxy\.env|\/\.protos\/|\.pem$|\.p12$|\.key$|id_rsa|credentials|\.npmrc$|\.netrc$/i;

/** a path under root, or root itself: not a sibling that starts the same way, not through a parent */
export function within(root: string, p: string): boolean {
  const r = path.relative(root, p);
  return r === '' || (r !== '..' && !r.startsWith(`..${path.sep}`) && !path.isAbsolute(r));
}

/** a path a job may name: inside the repository, and not a secret. Symbolic links are followed first, so a link cannot
 *  reach outside or into a secret. Returns the real path. */
export function allowedPath(root: string, cwd: string, p: string): string {
  const a = path.resolve(cwd, p);
  const real = fs.existsSync(a) ? fs.realpathSync(a) : a;
  const home = fs.existsSync(root) ? fs.realpathSync(root) : root;
  if (!within(home, real) || !within(root, a)) throw new Error(`${p} is outside the repository`);
  if (SECRET.test(a) || SECRET.test(real)) throw new Error(`${p} is a key, token or address: not read`);
  return real;
}

/** an argument that names a place on disk (it has a slash, or starts with a dot or a tilde) */
const pathLike = (x: string) => /\/|^\.|^~/.test(x);

/** every argument that names a place is one the job may name: a command can read whatever path it is given */
export function argumentsOk(root: string, cwd: string, argv: string[]): boolean {
  return argv.every((x) => {
    if (!pathLike(x)) return true;
    try { allowedPath(root, cwd, x.replace(/^--?[^=]+=/, '')); return true; } catch { return false; }
  });
}

/** running a script, or a program's own code, reads and writes what its code says: an eval flag is refused outright */
export const EVAL_FLAG = /^(-e|-p|--eval|--print)$/;

/** a glob as a regular expression over full paths: a star matches within one folder, two stars across folders (and a
 *  two-star segment may be no folder at all) */
export function globRe(g: string): RegExp {
  const body = g
    .replace(/[.+^${}()|[\]\\]/g, '\\$&')
    .replace(/\*\*\//g, '\x00').replace(/\*\*/g, '\x01').replace(/\*/g, '[^/]*')
    .replace(/\x00/g, '(.*/)?').replace(/\x01/g, '.*');
  return new RegExp(`^${body}$`);
}

/** a command line split into its words, quoted parts kept whole; null when a shell would act on something in it */
export function words(c: string): string[] | null {
  if (/[;&|<>`$\n]/.test(c.replace(/'[^']*'/g, '').replace(/"[^"]*"/g, ''))) return null;
  const out: string[] = [];
  let cur = '', q: string | null = null, has = false;
  for (const ch of c) {
    if (q) { if (ch === q) q = null; else cur += ch; continue; }
    if (ch === '"' || ch === "'") { q = ch; has = true; continue; }
    if (/\s/.test(ch)) { if (cur || has) { out.push(cur); cur = ''; has = false; } continue; }
    cur += ch;
  }
  if (q) return null;
  if (cur || has) out.push(cur);
  return out;
}

/** a command line is one the brief allowed: an allowed command, then its arguments (a brief that allows node allows what node runs) */
export const commandAllowed = (c: string, allowed: string[]) => allowed.some((a) => c === a || c.startsWith(`${a} `));

/** a command the job may run: allowed, with no eval flag, and with every path it names inside the repository and not a secret */
export function commandOk(root: string, cwd: string, c: string, allowed: string[], argv: string[]): boolean {
  return commandAllowed(c, allowed) && !argv.some((x) => EVAL_FLAG.test(x)) && argumentsOk(root, cwd, argv.slice(1));
}

/** only the latest pictures stay in a conversation: each earlier one becomes a line saying it was left out */
export function dropOldImages(messages: Anthropic.Beta.BetaMessageParam[], keep = 6): void {
  let seen = 0;
  for (let i = messages.length - 1; i >= 0; i--) {
    const c = messages[i]?.content;
    if (!c || typeof c === 'string') continue;
    for (const b of c) {
      if (b.type !== 'tool_result' || !Array.isArray(b.content)) continue;
      b.content = b.content.map((x) => (x.type === 'image' && ++seen > keep ? { type: 'text' as const, text: '(a picture seen earlier, left out to save room)' } : x));
    }
  }
}

/** why a job must stop before its next call, or null: one more call of this tier would pass the work's cap or the run's budget */
export function stopFor(spent: number, runCost: number, margin: number, cap: number, budget: number): string | null {
  if (spent + margin > cap) return `Stopped: the work has spent $${spent.toFixed(2)} of its $${cap} cap.`;
  if (runCost + margin > budget) return `Stopped: this run has spent $${runCost.toFixed(2)} of its $${budget}.`;
  return null;
}

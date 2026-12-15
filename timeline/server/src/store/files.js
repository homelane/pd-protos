// Local JSON persistence: saved plans and edited assumptions. Writes are atomic (temp file + rename).
import { readFileSync, writeFileSync, renameSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';

function readJson(path, fallback) {
  if (!existsSync(path)) return fallback;
  try { return JSON.parse(readFileSync(path, 'utf8')); } catch { return fallback; }
}
function writeJson(path, value) {
  const tmp = `${path}.${process.pid}.tmp`;
  writeFileSync(tmp, JSON.stringify(value, null, 1));
  renameSync(tmp, path);
}

export function createAssumptionStore(dataDir) {
  const defaults = JSON.parse(readFileSync(join(dataDir, 'assumptions.default.json'), 'utf8'));
  const localPath = join(dataDir, 'assumptions.local.json');
  const merged = () => {
    const local = readJson(localPath, {});
    const values = {};
    for (const [k, v] of Object.entries(defaults.values)) {
      values[k] = k in local ? { ...v, value: local[k], edited: local[k] !== v.value, defaultValue: v.value } : { ...v, edited: false, defaultValue: v.value };
    }
    return { ...defaults, values };
  };
  return {
    get: merged,
    update(changes) {
      const local = readJson(localPath, {});
      for (const [k, val] of Object.entries(changes || {})) {
        const def = defaults.values[k];
        if (!def) throw Object.assign(new Error(`Unknown assumption: ${k}`), { statusCode: 400 });
        if (def.options ? !def.options.includes(val) : !(typeof val === 'number' && Number.isFinite(val) && val >= 0)) {
          throw Object.assign(new Error(`Bad value for ${k}`), { statusCode: 400 });
        }
        if (val === def.value) delete local[k]; else local[k] = val;
      }
      writeJson(localPath, local);
      return merged();
    },
    reset() { writeJson(localPath, {}); return merged(); },
  };
}

export function createPlanStore(dataDir) {
  const path = join(dataDir, 'plans.json');
  const all = () => readJson(path, []);
  return {
    list: () => all().map(({ quoteSnapshot, ...p }) => p).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
    get: (id) => all().find((p) => p.id === id) ?? null,
    save(input) {
      const plans = all();
      const now = new Date().toISOString();
      const existing = input.id ? plans.find((p) => p.id === input.id) : null;
      const rec = { ...(existing || { id: randomUUID(), createdAt: now }), ...input, id: existing?.id ?? input.id ?? randomUUID(), updatedAt: now };
      writeJson(path, existing ? plans.map((p) => (p.id === rec.id ? rec : p)) : [...plans, rec]);
      return rec;
    },
    remove(id) {
      const plans = all();
      const kept = plans.filter((p) => p.id !== id);
      writeJson(path, kept);
      return kept.length !== plans.length;
    },
  };
}

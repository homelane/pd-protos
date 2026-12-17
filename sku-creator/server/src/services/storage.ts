import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { config } from '../config.js';
import { one, type Queryable } from '../db.js';

export interface StoredAsset { id: string; storage_key: string; file_name: string; mime_type: string; byte_size: number; meta: Record<string, unknown> }

const EXT_MIME: Record<string, string> = {
  '.pdf': 'application/pdf', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.webp': 'image/webp', '.gif': 'image/gif', '.glb': 'model/gltf-binary', '.svg': 'image/svg+xml',
  '.dwg': 'application/acad', '.dxf': 'image/vnd.dxf', '.txt': 'text/plain', '.md': 'text/markdown',
  '.usdz': 'model/vnd.usdz+zip',
};

export function mimeFor(fileName: string, fallback = 'application/octet-stream'): string {
  return EXT_MIME[path.extname(fileName).toLowerCase()] ?? fallback;
}

/** Content-addressed store: same bytes are stored once and reuse one asset row. */
export async function storeBuffer(
  buf: Buffer, fileName: string, mimeType: string, meta: Record<string, unknown> = {}, on?: Queryable,
): Promise<StoredAsset> {
  const sha = crypto.createHash('sha256').update(buf).digest('hex');
  const existing = await one<StoredAsset>(`select id, storage_key, file_name, mime_type, byte_size, meta from asset where sha256 = $1`, [sha], on);
  if (existing) return existing;
  const ext = path.extname(fileName).toLowerCase() || '';
  const key = `${sha.slice(0, 2)}/${sha}${ext}`;
  const full = path.join(config.storageDir, key);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, buf);
  return (await one<StoredAsset>(
    `insert into asset (sha256, file_name, mime_type, byte_size, storage_key, meta)
     values ($1, $2, $3, $4, $5, $6) returning id, storage_key, file_name, mime_type, byte_size, meta`,
    [sha, fileName, mimeType, buf.length, key, meta], on,
  ))!;
}

export function readStored(storageKey: string): Buffer {
  const full = path.resolve(config.storageDir, storageKey);
  if (!full.startsWith(config.storageDir + path.sep)) throw new Error('bad storage key');
  return fs.readFileSync(full);
}

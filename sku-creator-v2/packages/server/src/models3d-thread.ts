// The 3D platform's worker thread: each model built off the server's main thread, so a batch of two thousand never
// slows a screen (docs/3d-platform.md, section 6). It is handed what to build and hands back the files and the checks.
import { parentPort } from 'node:worker_threads';
import { buildModel, type BuildIn } from './models3d-build.ts';

parentPort!.on('message', async (m: { id: number; input: BuildIn }) => {
  try {
    const out = await buildModel(m.input);
    parentPort!.postMessage({ id: m.id, out }, Object.values(out.files).map((f) => f.buffer as ArrayBuffer));
  } catch (e) {
    parentPort!.postMessage({ id: m.id, error: (e as Error).message });
  }
});

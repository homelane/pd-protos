// The screens, built into dist/ for v2's server to serve: one script and one stylesheet, no bundler but esbuild (which
// v2 already has for the engine bundle). npm run web:build; npm run web:watch rebuilds on every save.
import fs from 'node:fs';
import path from 'node:path';
import * as esbuild from 'esbuild';

const HERE = import.meta.dirname, OUT = path.join(HERE, 'dist');
// the old split files go: their names change with what is in them
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });
fs.copyFileSync(path.join(HERE, 'src/index.html'), path.join(OUT, 'index.html'));
const opts = {
  entryPoints: { app: path.join(HERE, 'src/main.tsx'), 'app-css': path.join(HERE, 'src/styles.css') },
  // split: each screen its own file, loaded when opened, and what they share (React, three.js) in files of its own
  bundle: true, splitting: true, chunkNames: 'chunk-[hash]', format: 'esm', target: 'es2022', outdir: OUT, minify: !process.argv.includes('--dev'), sourcemap: true,
  jsx: 'automatic', define: { 'process.env.NODE_ENV': '"production"' }, logLevel: 'info',
};
// app-css.css is named app.css for the page
const rename = { name: 'rename-css', setup(b) { b.onEnd(() => { const f = path.join(OUT, 'app-css.css'); if (fs.existsSync(f)) fs.renameSync(f, path.join(OUT, 'app.css')); for (const x of ['app-css.js', 'app-css.js.map', 'app-css.css.map']) fs.rmSync(path.join(OUT, x), { force: true }); }); } };
if (process.argv.includes('--watch')) { const ctx = await esbuild.context({ ...opts, plugins: [rename] }); await ctx.watch(); }
else await esbuild.build({ ...opts, plugins: [rename] });

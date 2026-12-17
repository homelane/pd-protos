// @ts-check
import { defineConfig } from 'astro/config';
import react from '@astrojs/react';
import node from '@astrojs/node';
import vercel from '@astrojs/vercel';
import { fileURLToPath } from 'node:url';

// One codebase, two brands. BRAND=designcafe builds DesignCafe's site from src/content/designcafe/
// with its theme; anything else is HomeLane. Each brand gets its own port, build folder and caches,
// so both can run side by side (src/brand.ts holds what differs). Astro runs one dev server per
// project folder, so DesignCafe's dev server starts from ../web-dc, whose config calls this one.
// Paths here are absolute, so the same config works from either folder.
const HERE = (p) => fileURLToPath(new URL(p, import.meta.url));

// Pages are prerendered to plain HTML (what AI crawlers read).
// Only the gate, estimate and facts-review routes run on the server.
// DEPLOY_TARGET=vercel builds for Vercel behind a password (scripts/vercel-build.mjs); otherwise this Mac only.
export function brandConfig(brand = process.env.BRAND) {
  const BRAND = brand === 'designcafe' ? 'designcafe' : 'homelane';
  const DC = BRAND === 'designcafe';
  const VERCEL = process.env.DEPLOY_TARGET === 'vercel';
  return defineConfig({
  site: DC ? 'https://www.designcafe.com' : 'https://www.homelane.com',
  srcDir: HERE('./src'),
  publicDir: HERE('./public'),
  outDir: HERE(DC ? './dist-dc' : './dist'),
  cacheDir: HERE(DC ? './node_modules/.astro-dc' : './node_modules/.astro'),
  output: 'static',
  adapter: VERCEL ? vercel() : node({ mode: 'standalone' }),
  integrations: [
    react(),
    // client:assistant: the assistant loads on first use, so pages ship no React until then.
    { name: 'assistant-directive', hooks: { 'astro:config:setup': ({ addClientDirective }) => addClientDirective({ name: 'assistant', entrypoint: HERE('./src/directives/assistant.js') }) } },
  ],
  // Product photos are resized at build time (src/components/Photo.astro).
  image: { domains: ['super.homelane.com', 'media.designcafe.com'] },
  // Private prototype: served on this Mac only, never on the local network.
  server: { port: DC ? 5202 : 5201, host: 'localhost' },
  // Separate dependency caches so a production build never overwrites the
  // dev server's pre-bundled React (which broke islands mid-session).
  vite: {
    cacheDir: HERE(`./node_modules/.vite${process.argv.includes('build') ? '-build' : ''}${DC ? '-dc' : ''}`),
    // The brand, for code that runs in the browser too (src/brand.ts)
    define: { __BRAND__: JSON.stringify(BRAND), __DEPLOY__: JSON.stringify(VERCEL ? 'vercel' : '') },
    // A Vercel build never reads web/.env: Astro would compile its values (the Claude key) into the server code
    ...(VERCEL ? { envDir: HERE('./.vercel-no-env') } : {}),
    // DesignCafe's dev server runs from ../web-dc but serves this folder's src and node_modules
    server: { fs: { allow: [HERE('.')] } },
    // Bundle React up front so dev never re-bundles it mid-session (that once served
    // the production runtime to islands: "_jsxDEV is not a function").
    optimizeDeps: { include: ['react', 'react-dom', 'react-dom/client', 'react/jsx-runtime', 'react/jsx-dev-runtime'] },
  },
});
}

export default brandConfig();

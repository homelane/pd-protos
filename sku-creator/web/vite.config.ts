import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const api = process.env.SKU_API ?? 'http://127.0.0.1:4100';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5195,
    strictPort: true,
    // the storefront is served by the API server (server/src/routes/storefront.ts): one application at one link
    proxy: { '/api': api, '/files': api, '/storefront': api },
  },
});

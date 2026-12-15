import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// The API runs on 5190 (server/). In dev, Vite proxies /api to it.
export default defineConfig({
  plugins: [react()],
  server: { port: 5191, strictPort: true, proxy: { '/api': 'http://127.0.0.1:5190' } },
});

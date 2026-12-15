// The web app on this Mac (127.0.0.1:5292). /api goes to Restyle's API on 127.0.0.1:5291, so the browser talks to one origin.
import path from 'node:path'
import { fileURLToPath } from 'node:url'
const API = process.env.RESTYLE_API || 'http://127.0.0.1:5291'
export default {
  reactStrictMode: true,
  poweredByHeader: false,
  outputFileTracingRoot: path.dirname(fileURLToPath(import.meta.url)),
  async rewrites() { return [{ source: '/api/:path*', destination: `${API}/api/:path*` }] },
  // the API takes photos up to 10 MB, sent as base64
  experimental: { proxyClientMaxBodySize: '16mb' },
}

// The Protos gateway: the front door of the containers (containers/README.md).
// Every Protos app listens on 127.0.0.1 only, as it does on the Mac. In compose.yaml every product's container shares
// this container's network, so the apps reach each other on 127.0.0.1 exactly as they do on the Mac, and this gateway
// listens on the shared network's own address for each app's port plus PROTOS_PORT_SHIFT (20000), passing the bytes to
// the app's own port on loopback. It never holds an app's own port number on any address, so a dev server that checks
// its port on every address (Vite, Astro) keeps it. Docker publishes each app's port on the Mac's 127.0.0.1 only, so
// nothing outside this Mac can reach them.
// A dev server that took localhost's IPv6 address (Vite, Astro) is reached on ::1 when 127.0.0.1 refuses.
import net from 'node:net'
import os from 'node:os'

const SHIFT = Number(process.env.PROTOS_PORT_SHIFT ?? 20000)
const ports = String(process.env.PROTOS_PORTS || '').split(/[\s,]+/).filter(Boolean).map(Number)
const own = Object.values(os.networkInterfaces()).flat()
  .filter((a) => a && a.family === 'IPv4' && !a.internal).map((a) => a.address)
if (!ports.length) { console.error('gateway: set PROTOS_PORTS to the ports to pass through'); process.exit(1) }
if (!own.length) { console.error('gateway: this container has no network address to listen on'); process.exit(1) }

function link(client, port, targets) {
  const [host, ...rest] = targets
  const app = net.connect({ host, port })
  let up = false
  app.once('connect', () => {
    up = true
    client.pipe(app)
    app.pipe(client)
  })
  app.on('error', () => {
    if (!up && rest.length) return link(client, port, rest)
    client.destroy()
  })
  client.once('close', () => app.destroy())
}

for (const port of ports) {
  for (const address of own) {
    const server = net.createServer((client) => {
      client.on('error', () => {})
      link(client, port, ['127.0.0.1', '::1'])
    })
    server.on('error', (e) => console.error(`gateway: ${address}:${port + SHIFT} ${e.code || e.message}`))
    server.listen(port + SHIFT, address)
  }
}
console.log(`gateway: passing ${ports.length} ports from ${own.join(', ')} (each + ${SHIFT}) to the apps on loopback`)

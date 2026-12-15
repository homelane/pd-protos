// Nothing leaves this machine except a question to Claude's API. Any other outbound request is refused here, so a
// mistake in the code cannot send a customer record anywhere else. localhost is allowed (the app's own server).
const ALLOW = new Set(['api.anthropic.com', '127.0.0.1', 'localhost', '[::1]'])
const real = globalThis.fetch
globalThis.fetch = async (input, init) => {
  const url = new URL(typeof input === 'string' || input instanceof URL ? input : input.url)
  if (!ALLOW.has(url.hostname)) throw new Error(`Blocked outbound request to ${url.hostname}: Customer 360 reaches only api.anthropic.com`)
  return real(input, init)
}

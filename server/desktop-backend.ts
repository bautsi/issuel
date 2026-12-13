import { randomBytes, timingSafeEqual } from 'node:crypto'
import { once } from 'node:events'
import { createServer } from 'node:http'
import { getRequestListener } from '@hono/node-server'
import type { DesktopConfig } from './auth.ts'
import { createServerApp } from './app.ts'

const hostname = '127.0.0.1'
const port = 47853
const host = `${hostname}:${port}`
export const desktopOrigin = `http://${host}`
export const desktopRequestHeader = 'X-Issuel-Desktop'

const contentSecurityPolicy = [
  "default-src 'none'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'", // The existing UI sets inline styles for menus and color controls.
  "img-src 'self' https: data:",
  "connect-src 'self'",
  "font-src 'self'",
  "base-uri 'none'",
  "frame-ancestors 'none'",
  "form-action 'none'",
].join('; ')

export function createDesktopServerApp(
  clientRoot: string,
  settings: Omit<DesktopConfig, 'origin' | 'mode'>,
) {
  const requestKey = randomBytes(32).toString('base64url')
  const expected = Buffer.from(requestKey)
  const auth = createServerApp(clientRoot, {
    config: { ...settings, origin: desktopOrigin, mode: 'desktop' },
    guard: async (c, next) => {
      const origin = c.req.header('Origin')
      const key = Buffer.from(c.req.header(desktopRequestHeader) ?? '')
      if (
        c.req.header('Host') !== host ||
        (origin !== undefined && origin !== desktopOrigin) ||
        c.req.header('Sec-Fetch-Site') === 'cross-site' ||
        key.length !== expected.length ||
        !timingSafeEqual(key, expected)
      )
        return c.text('Forbidden', 403)
      c.header('Content-Security-Policy', contentSecurityPolicy)
      c.header('Referrer-Policy', 'no-referrer')
      c.header('X-Content-Type-Options', 'nosniff')
      c.header('X-Frame-Options', 'DENY')
      await next()
    },
  })
  return { ...auth, requestKey }
}

export async function startDesktopBackend(
  clientRoot: string,
  settings: Omit<DesktopConfig, 'origin' | 'mode'>,
  signal: AbortSignal,
) {
  const auth = createDesktopServerApp(clientRoot, settings)
  const server = createServer(
    getRequestListener(auth.app.fetch, {
      overrideGlobalObjects: false,
      hostname,
    }),
  )

  try {
    signal.throwIfAborted()
    const listening = once(server, 'listening', { signal })
    server.listen({ host: hostname, port, exclusive: true })
    await listening
  } catch (error) {
    server.close()
    auth.close()
    throw error
  }

  return {
    requestKey: auth.requestKey,
    async stop() {
      auth.cancelSignIn()
      await new Promise<void>((done) => {
        const deadline = setTimeout(() => server.closeAllConnections(), 2000)
        server.close(() => {
          clearTimeout(deadline)
          done()
        })
      })
      auth.close()
    },
  }
}

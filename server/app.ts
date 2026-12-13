import { serveStatic } from '@hono/node-server/serve-static'
import { Hono, type MiddlewareHandler } from 'hono'
import { createAuth, type DesktopConfig } from './auth.ts'
import { requestLogging } from './logging.ts'

export function createServerApp(
  clientRoot: string,
  desktop?: { config: DesktopConfig; guard: MiddlewareHandler },
) {
  const app = new Hono()
  const auth = createAuth(desktop?.config)
  if (desktop) app.use('*', desktop.guard)
  app.use('/api/*', requestLogging)
  app.route('/api', auth.app)
  app.get('/api/health', (c) => c.json({ status: 'ok' }))
  app.all('/api/*', (c) => c.json({ error: 'Not found' }, 404))

  app.use('*', serveStatic({ root: clientRoot }))
  app.get('/assets/*', (c) => c.notFound())
  const index = serveStatic({ root: clientRoot, path: 'index.html' })
  app.get('*', async (c, next) => {
    if (!c.req.header('Accept')?.includes('text/html')) return c.notFound()
    return (await index(c, next)) ?? c.notFound()
  })
  return { app, close: auth.close, cancelSignIn: auth.cancelSignIn }
}

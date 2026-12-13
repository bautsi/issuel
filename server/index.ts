import { serve } from '@hono/node-server'
import { createServerApp } from './app.ts'

const port = Number(process.env.PORT ?? 3000)
const hostname = process.env.NODE_ENV === 'production' ? '0.0.0.0' : undefined
const { app, close } = createServerApp('./dist/client')
const server = serve({ fetch: app.fetch, port, hostname }, (info) => {
  console.log(`Issuel server listening on http://localhost:${info.port}`)
})

process.on('SIGINT', () => server.close(close))
process.on('SIGTERM', () => server.close(close))

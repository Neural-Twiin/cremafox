import { serve } from '@hono/node-server'
import { app } from './app'

const port = Number(process.env.PORT ?? 3000)
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error('PORT must be an integer between 1 and 65535')
}

const server = serve({ fetch: app.fetch, hostname: '0.0.0.0', port })
function stop() {
  server.close(error => {
    if (error) {
      console.error(error)
      process.exitCode = 1
    }
  })
}

process.once('SIGTERM', stop)
process.once('SIGINT', stop)

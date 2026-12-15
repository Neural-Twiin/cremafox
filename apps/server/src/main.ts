import { resolve } from 'node:path'
import { serve } from '@hono/node-server'
import { createApp } from './app'
import { loadConfig } from './config'
import { report } from './i18n'
import { readMigrations } from './persistence/migrations'
import { startup } from './persistence/startup'
import { runStorageChecks } from './storage/checks'

try {
  const dir = runStorageChecks()
  const { port, secret } = loadConfig(process.env)
  const db = startup(dir, readMigrations())
  const app = createApp({ db, secret, staticRoot: resolve(import.meta.dirname, '../../web') })
  const server = serve({ fetch: app.fetch, hostname: '0.0.0.0', port })
  function finish(error?: Error) {
    db?.$client.close()
    if (error) report(error, 'server.failed')
  }
  server.once('error', finish)
  const stop = () => server.close(finish)
  process.once('SIGTERM', stop)
  process.once('SIGINT', stop)
} catch (error) {
  report(error, 'server.failed')
}

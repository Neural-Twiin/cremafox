import { resolve } from 'node:path'
import { serveStatic } from '@hono/node-server/serve-static'
import { Hono } from 'hono'

export const app = new Hono()
const root = resolve(import.meta.dirname, '../../web')

// shortcut: placeholder health payload with no storage checks, M1-04 adds storage checks and setup_required (X7, X12)
app.get('/healthz', c => c.json({ status: 'ok' }))
app.get('/assets/*', serveStatic({ root }), c => c.notFound())
app.get('*', serveStatic({ root, path: 'index.html' }))

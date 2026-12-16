import { favouriteRoutes } from './routes/favourites'
import { shotRoutes } from './routes/shots'
import { equipmentRoutes } from './routes/equipment'
import { serveStatic } from '@hono/node-server/serve-static'
import { Hono } from 'hono'
import { guard } from './auth/guard'
import type { Env } from './auth/session'
import { body } from './http/body'
import { ApiError, toResponse } from './http/errors'
import { say } from './i18n'
import type { Db } from './persistence/open'
import { authRoutes } from './routes/auth'
import { peopleRoutes } from './routes/people'
import { sessionRoutes } from './routes/session'

interface Options {
  db: Db | null
  staticRoot: string
  secret: string
  now?: () => number
  log?: (message: string) => void
  beforeWrite?: () => void
  afterFavouriteClose?: (db: Db, favouriteId: string) => void
  afterRatingWrite?: (db: Db, shotId: string) => void
  beforeSelect?: () => void
  beforeCreateTransaction?: () => Promise<void>
}

export function createApp({ db, staticRoot: root, secret, now = Date.now, log = console.error,
  beforeWrite, beforeSelect, beforeCreateTransaction, ...writeHooks }: Options) {
  const app = new Hono<Env>()
  app.onError(error => {
    const response = toResponse(error)
    if (response.status === 500) log(say('http.internal'))
    return response
  })
  app.get('/healthz', c => {
    if (!db) return c.json({ status: 'setup_required' })
    try {
      db.$client.prepare('SELECT 1').get()
      return c.json({ status: 'ok' })
    } catch {
      log(say('http.internal'))
      return c.json({ status: 'error' }, 503)
    }
  })
  app.use('/api/*', guard(db, secret, now), body)
  authRoutes(app, db, secret, now)
  sessionRoutes(app, beforeSelect)
  peopleRoutes(app, beforeWrite)
  shotRoutes(app, { beforeWrite, ...writeHooks })
  favouriteRoutes(app, { beforeWrite, ...writeHooks })
  equipmentRoutes(app, beforeCreateTransaction)
  app.get('/assets/*', serveStatic({ root }), c => c.notFound())
  const shell = serveStatic({ root, path: 'index.html' })
  app.get('*', (c, next) => /^\/api(?:\/|$)/.test(c.req.path) ? next() : shell(c, next))
  app.notFound(c => /^\/api(?:\/|$)/.test(c.req.path) ? toResponse(new ApiError('not_found')) : c.text('', 404))
  return app
}

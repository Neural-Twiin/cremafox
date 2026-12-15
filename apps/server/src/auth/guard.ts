import { eq } from 'drizzle-orm'
import { getSignedCookie } from 'hono/cookie'
import type { MiddlewareHandler } from 'hono'
import { ApiError } from '../http/errors'
import { logins, sessions } from '../persistence/schema'
import type { Db } from '../persistence/open'
import { cookieName, day, digest, type Env, issueCookie, stamp } from './session'

export const PUBLIC_API_ROUTES = new Set(['POST /api/auth/login'])

export function guard(db: Db | null, secret: string, now: () => number): MiddlewareHandler<Env> {
  return async (c, next) => {
    c.header('Cache-Control', 'no-store')
    if (PUBLIC_API_ROUTES.has(c.req.method + ' ' + c.req.path)) return next()
    const token = await getSignedCookie(c, secret, cookieName)
    if (!db || !token) throw new ApiError('unauthenticated')
    const tokenHash = digest(token)
    const match = eq(sessions.tokenHash, tokenHash)
    const row = db.select({ householdId: logins.householdId,
      expiresAt: sessions.expiresAt, lastUsedAt: sessions.lastUsedAt })
      .from(sessions).innerJoin(logins, eq(logins.id, sessions.loginId)).where(match).get()
    if (!row) throw new ApiError('unauthenticated')
    const time = now()
    if (time > Date.parse(row.expiresAt)) {
      db.delete(sessions).where(match).run()
      throw new ApiError('unauthenticated')
    }
    if (time - Date.parse(row.lastUsedAt) > day && c.req.path !== '/api/auth/logout') {
      if (!db.update(sessions).set(stamp(time)).where(match).run().changes) throw new ApiError('unauthenticated')
      await issueCookie(c, token, secret)
    }
    c.set('session', { db, householdId: row.householdId, tokenHash, now })
    return next()
  }
}

import { randomBytes } from 'node:crypto'
import { eq, lt } from 'drizzle-orm'
import type { Hono } from 'hono'
import { deleteCookie } from 'hono/cookie'
import { validUser } from '../auth/credentials'
import { loginQueue } from '../auth/login-queue'
import { verifyPassword } from '../auth/password'
import { cookieName, digest, type Env, issueCookie, stamp } from '../auth/session'
import { ApiError, invalid } from '../http/errors'
import type { Db } from '../persistence/open'
import { households, logins, sessions } from '../persistence/schema'

export function authRoutes(app: Hono<Env>, db: Db | null, secret: string, now: () => number) {
  const enqueue = loginQueue()
  app.post('/api/auth/login', async c => {
    if (!db) throw new ApiError('not_set_up')
    const { username, password } = c.get('body')
    if (typeof username !== 'string') invalid('username')
    if (typeof password !== 'string') invalid('password')
    const name = validUser(username)
    const { token, household } = await enqueue(async () => {
      const find = () => db.select({ id: logins.id, hash: logins.passwordHash, name: households.name })
        .from(logins).innerJoin(households, eq(households.id, logins.householdId))
        .where(eq(logins.username, name ?? '')).get()
      const login = find()
      if (!await verifyPassword(password, login?.hash) || !login) throw new ApiError('invalid_credentials')
      const token = randomBytes(32).toString('hex')
      db.transaction(tx => {
        // A reset during scrypt must also revoke this in-flight sign-in.
        if (find()?.hash !== login.hash) throw new ApiError('invalid_credentials')
        const times = stamp(now())
        tx.delete(sessions).where(lt(sessions.expiresAt, times.lastUsedAt)).run()
        tx.insert(sessions).values({ tokenHash: digest(token), loginId: login.id,
          createdAt: times.lastUsedAt, ...times }).run()
      }, { behavior: 'immediate' })
      return { token, household: { name: login.name } }
    })
    await issueCookie(c, token, secret)
    return c.json({ household, activePersonId: null, selectionRevision: 0 })
  })
  app.post('/api/auth/logout', c => {
    const { db, tokenHash } = c.get('session')
    db.delete(sessions).where(eq(sessions.tokenHash, tokenHash)).run()
    deleteCookie(c, cookieName, { path: '/' })
    return c.body(null, 204)
  })
}

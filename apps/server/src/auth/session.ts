import { createHash } from 'node:crypto'
import { setSignedCookie } from 'hono/cookie'
import type { Context } from 'hono'
import { and, eq } from 'drizzle-orm'
import type { Db } from '../persistence/open'
import { households, sessions, people } from '../persistence/schema'
import { ApiError } from '../http/errors'

export type Session = { db: Db, tokenHash: string, householdId: string, now: () => number }
export type Env = { Variables: { session: Session, body: Record<string, unknown> } }
export const cookieName = 'crema_session'
export const day = 86400000
export const digest = (token: string) => createHash('sha256').update(token).digest('hex')
export const stamp = (now: number) => ({
  lastUsedAt: new Date(now).toISOString(), expiresAt: new Date(now + 30 * day).toISOString(),
})

export function issueCookie(c: Context<Env>, token: string, secret: string) {
  return setSignedCookie(c, cookieName, token, secret, {
    path: '/', httpOnly: true, sameSite: 'Lax', maxAge: 30 * day / 1000,
    secure: c.req.url.startsWith('https:') || c.req.header('X-Forwarded-Proto') === 'https',
  })
}

function selection(session: Session) {
  const { db, tokenHash, now } = session
  const row = db.select().from(sessions).where(eq(sessions.tokenHash, tokenHash)).get()
  if (!row || now() > Date.parse(row.expiresAt)) throw new ApiError('unauthenticated')
  return { activePersonId: row.activePersonId, selectionRevision: row.selectionRevision }
}

// Household writes also recheck revocation under the lock, without choosing a profile.
export function requireLiveSession(session: Session): void {
  selection(session)
}

export function sessionSummary(c: Context<Env>) {
  const session = c.get('session')
  const household = session.db.select({ name: households.name }).from(households)
    .where(eq(households.id, session.householdId)).get()
  return { household, ...selection(session) }
}

export function requireActivePerson(c: Context<Env>) {
  const id = c.req.header('X-Crema-Person')
  if (!id || !/^[0-7][0-9A-HJKMNP-TV-Z]{25}$/.test(id)) throw new ApiError('person_required')
  const { activePersonId } = selection(c.get('session'))
  if (!activePersonId) throw new ApiError('no_active_person')
  if (activePersonId !== id) throw new ApiError('person_mismatch', { activePersonId })
  return id
}

export function selectPerson(session: Session, personId: string, expectedRevision: number) {
  const { db, tokenHash } = session
  const current = selection(session)
  if (current.selectionRevision !== expectedRevision) throw new ApiError('selection_changed', current)
  const next = { activePersonId: personId, selectionRevision: expectedRevision + 1 }
  if (!db.select({ id: people.id }).from(people).where(and(eq(people.id, personId),
    eq(people.householdId, session.householdId))).get()) throw new ApiError('not_found')
  const result = db.update(sessions).set(next).where(and(
    eq(sessions.tokenHash, tokenHash), eq(sessions.selectionRevision, expectedRevision))).run()
  if (result.changes !== 1) throw new ApiError('selection_changed', selection(session))
  return next
}

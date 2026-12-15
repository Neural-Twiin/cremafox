import { and, eq } from 'drizzle-orm'
import { requireLiveSession, type Session } from '../../auth/session'
import { ApiError } from '../../http/errors'
import { creationKeys } from '../schema'
import { find, get } from './equipment'

export async function createOnce(session: Session, scope: 'grinder' | 'bag', key: string | undefined,
  insert: (now: string) => string, beforeCreateTransaction?: () => Promise<void>) {
  if (!key || !/^[A-Za-z0-9_-]{8,64}$/.test(key)) throw new ApiError('idempotency_key_required')
  await beforeCreateTransaction?.()
  const { db, householdId } = session
  const result = db.transaction(() => {
    requireLiveSession(session)
    const previous = db.select().from(creationKeys).where(and(eq(creationKeys.householdId, householdId),
      eq(creationKeys.scope, scope), eq(creationKeys.key, key))).get()
    if (previous) {
      if (!previous.recordId) throw new ApiError('idempotency_key_retired')
      const record = find(db, householdId, scope, previous.recordId)
      if (!record) throw new ApiError('created_then_deleted')
      return { record, created: false }
    }

    const attempt = { householdId, scope, key, createdAt: new Date(session.now()).toISOString() }
    let recordId
    try {
      // Keep the refusal even if an insert needs to roll back to the savepoint.
      recordId = db.transaction(() => insert(attempt.createdAt))
    } catch (error) {
      if (!(error instanceof ApiError) || !['validation_failed', 'coffee_exists', 'coffee_changed',
        'coffee_archived', 'coffee_gone'].includes(error.code)) throw error
      db.insert(creationKeys).values({ ...attempt, outcome: 'refused' }).run()
      return error
    }
    db.insert(creationKeys).values({ ...attempt, outcome: 'created', recordId }).run()
    return { record: get(db, householdId, scope, recordId), created: true }
  }, { behavior: 'immediate' })
  if (result instanceof ApiError) throw result
  return result
}

import type { Hono } from 'hono'
import { type Env, requireActivePerson, requireLiveSession } from '../auth/session'
import { create, getPerson, list, patch } from '../persistence/repositories/people'

export function peopleRoutes(app: Hono<Env>, beforeWrite?: () => void) {
  app.get('/api/people', c => {
    const { db, householdId } = c.get('session')
    return c.json(list(db, householdId))
  })
  app.post('/api/people', c => {
    const session = c.get('session')
    const { db, householdId, now } = session
    const { record, created } = db.transaction(() => {
      requireLiveSession(session)
      return create(db, householdId, c.get('body'), c.req.header('Idempotency-Key'), now())
    }, { behavior: 'immediate' })
    return c.json(record, created ? 201 : 200)
  })
  app.get('/api/me', c => {
    const { db, householdId } = c.get('session')
    return c.json(db.transaction(() => getPerson(db, householdId, requireActivePerson(c))))
  })
  app.patch('/api/me', c => {
    const { db, householdId } = c.get('session')
    beforeWrite?.()
    return c.json(db.transaction(() =>
      patch(db, householdId, requireActivePerson(c), c.get('body')), { behavior: 'immediate' }))
  })
}

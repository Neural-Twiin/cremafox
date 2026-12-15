import type { Hono } from 'hono'
import { type Env, selectPerson, sessionSummary } from '../auth/session'
import { invalid } from '../http/errors'

export function sessionRoutes(app: Hono<Env>, beforeSelect?: () => void) {
  app.get('/api/session', c => c.json(sessionSummary(c)))
  app.post('/api/session/person', c => {
    const { personId, expectedRevision } = c.get('body')
    if (typeof personId !== 'string') invalid('personId')
    if (typeof expectedRevision !== 'number' || !Number.isSafeInteger(expectedRevision) || expectedRevision < 0) {
      invalid('expectedRevision')
    }
    const session = c.get('session')
    beforeSelect?.()
    return c.json(session.db.transaction(() =>
      selectPerson(session, personId, expectedRevision), { behavior: 'immediate' }))
  })
}

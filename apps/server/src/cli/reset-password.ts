import { lstatSync } from 'node:fs'
import { join } from 'node:path'
import { eq } from 'drizzle-orm'
import { hashPassword } from '../auth/password'
import { say, StartupError } from '../i18n'
import { inspect, preflight } from '../persistence/inspect'
import type { Migration } from '../persistence/migrations'
import { connect, lock } from '../persistence/open'
import { logins, sessions } from '../persistence/schema'
import { password } from './prompt'

export interface ResetHooks { afterInspect?: () => void, timeout?: number }
export async function resetPassword(dir: string, set: Migration[], piped: boolean, hooks: ResetHooks = {}) {
  const path = join(dir, 'crema.sqlite')
  if (!lstatSync(path, { throwIfNoEntry: false })) throw new StartupError('reset.no_db')
  preflight(path, set, true, hooks.timeout)
  hooks.afterInspect?.()
  const passwordHash = await hashPassword(await password(piped))
  const db = connect(lock(path, hooks.timeout))
  try {
    inspect(db.$client, set, true)
    const [login, other] = db.select().from(logins).all()
    if (!login || other) throw new StartupError('db.not_from_setup')
    db.update(logins).set({ passwordHash }).where(eq(logins.id, login.id)).run()
    db.delete(sessions).where(eq(sessions.loginId, login.id)).run()
    db.$client.exec('COMMIT')
    console.log(say('reset.success', { username: login.username }))
  } finally { db.$client.close() }
}

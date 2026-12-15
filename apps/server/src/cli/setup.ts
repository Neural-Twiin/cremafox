import { linkSync, lstatSync, readdirSync, unlinkSync } from 'node:fs'
import { join } from 'node:path'
import { monotonicFactory } from 'ulid'
import { validateHousehold } from '@crema/domain'
import { validUser } from '../auth/credentials'
import { hashPassword } from '../auth/password'
import { errorCode, say, StartupError } from '../i18n'
import { migrate, type Migration } from '../persistence/migrations'
import { open, connect } from '../persistence/open'
import { createHousehold } from '../persistence/repositories/households'
import { privateFile, syncPath } from '../storage/files'
import { setupInput } from './prompt'

export interface SetupHooks {
  beforeLink?: () => void
  afterLink?: () => void
  fsyncDir?: typeof syncPath
  unlink?: typeof unlinkSync
}

function checkDestination(path: string) {
  for (const suffix of ['', '-wal', '-shm', '-journal']) {
    if (lstatSync(path + suffix, { throwIfNoEntry: false })) {
      throw new StartupError(suffix ? 'setup.sidecar_exists' : 'setup.db_exists', { path: path + suffix })
    }
  }
}

function notice(path: string) {
  console.error(say('setup.leftover_temp', { path }))
}

export async function setup(dir: string, set: Migration[], args: Parameters<typeof setupInput>, hooks: SetupHooks = {}) {
  const path = join(dir, 'crema.sqlite')
  checkDestination(path)
  for (const name of readdirSync(dir)) {
    if (/^crema\.sqlite\.setup-.*\.tmp$/.test(name)) notice(join(dir, name))
  }
  const input = await setupInput(...args)
  const result = validateHousehold({ name: input.household })
  if (!result.ok) throw new StartupError('setup.household_invalid')
  const username = validUser(input.username)
  if (!username) throw new StartupError('setup.username_invalid')
  const passwordHash = await hashPassword(input.password)
  const id = monotonicFactory()
  const createdAt = new Date().toISOString()
  const household = { ...result.value, id: id(), createdAt }
  const temp = privateFile(path + '.setup-')
  const sync = hooks.fsyncDir ?? syncPath
  let installed = false
  try {
    const db = open(temp, false)
    try {
      db.exec('PRAGMA journal_mode=DELETE; PRAGMA synchronous=FULL; PRAGMA foreign_keys=ON; BEGIN IMMEDIATE')
      migrate(db, set, 0, undefined, () => createHousehold(connect(db), household,
        { id: id(), householdId: household.id, username, passwordHash, createdAt }))
    } finally { db.close() }
    syncPath(temp)
    hooks.beforeLink?.()
    checkDestination(path)
    try {
      linkSync(temp, path)
    } catch (error) {
      const reason = errorCode(error)
      throw new StartupError(reason === 'EEXIST' ? 'setup.db_exists' : 'setup.link_failed', { path, reason })
    }
    installed = true
    hooks.afterLink?.()
    sync(dir)
  } catch (error) {
    if (installed) throw new StartupError('setup.durability_uncertain')
    if (error instanceof StartupError) throw error
    throw new StartupError('setup.failed', { reason: errorCode(error) })
  } finally {
    try { (hooks.unlink ?? unlinkSync)(temp) } catch { notice(temp) }
  }
  try { sync(dir) } catch { throw new StartupError('setup.durability_uncertain') }
  console.log(say('setup.success'))
}

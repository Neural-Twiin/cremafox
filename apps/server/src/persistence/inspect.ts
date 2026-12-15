import { dirname, join } from 'node:path'
import { StartupError } from '../i18n'
import { accessError, type Sqlite, withReader } from './open'
import type { Migration } from './migrations'

export function history(db: Sqlite) {
  return db.prepare('SELECT version, name, applied_at, app_version FROM schema_migrations ORDER BY version')
    .all() as { version: number, name: string, applied_at: string, app_version: string }[]
}

export function inspect(db: Sqlite, set: Migration[], reset = false) {
  const has = db.prepare("SELECT 1 FROM sqlite_schema WHERE type = 'table' AND name = ?")
  if (!has.get('schema_migrations')) throw new StartupError('db.not_from_setup')
  const rows = history(db)
  if (!rows.length || rows.some((row,i) =>
    row.version !== i + 1 || (set[i] && set[i].name !== row.name))) {
    throw new StartupError('db.schema_mismatch')
  }
  if (reset && rows.length !== set.length) throw new StartupError('reset.schema_differs')
  if (rows.length > set.length) {
    throw new StartupError('db.schema_newer', {
      actual: rows.length, expected: set.length, path: join(dirname(db.name), 'backups') + '/',
    })
  }
  if (!has.get('households') || db.prepare('SELECT count(*) FROM households').pluck().get() !== 1) {
    throw new StartupError('db.not_from_setup')
  }
  return rows
}

export function preflight(path: string, set: Migration[], reset: boolean, timeout?: number) {
  try {
    withReader(path, db => db.transaction(() => inspect(db, set, reset))(), timeout)
  } catch (error) {
    throw accessError(error, path)
  }
}

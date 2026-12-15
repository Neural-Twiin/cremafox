import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { APP_VERSION } from '../version'
import { StartupError } from '../i18n'
import type { Sqlite } from './open'

export type Migration = { name: string, sql: string }
export function readMigrations(path = join(import.meta.dirname, 'migrations')): Migration[] {
  const names = readdirSync(path).sort()
  if (!names.length || names.some((name,i) =>
    !/^\d{4}_[a-z][a-z0-9]*(_[a-z0-9]+)*\.sql$/.test(name) || Number(name.slice(0,4)) !== i+1)) {
    throw new StartupError('migration.files_invalid', { path })
  }
  return names.map(name => ({ name, sql: readFileSync(join(path, name), 'utf8') }))
}

export function migrationFailure(db: Pick<Sqlite, 'exec' | 'inTransaction'>,
  file: string, path: string, cause: unknown, violations?: string): never {
  if (!db.inTransaction) throw new StartupError('migration.ended_transaction', { file, path })
  const reason = violations ?? (cause instanceof Error ? cause.message : String(cause))
  try {
    db.exec('ROLLBACK')
    if (db.inTransaction) throw new Error()
  } catch {
    throw new StartupError('migration.rollback_failed', { file, path, reason })
  }
  throw new StartupError(violations ? 'migration.foreign_key_violation' : 'migration.failed', { file, path, reason })
}

export function migrate(db: Sqlite, set: Migration[], from: number, path?: string, seed?: () => void) {
  let file = set[from]!.name
  let violations
  try {
    if (!from) db.exec(`CREATE TABLE schema_migrations (
      version INTEGER PRIMARY KEY NOT NULL, name TEXT NOT NULL,
      applied_at TEXT NOT NULL, app_version TEXT NOT NULL)`)
    db.pragma('defer_foreign_keys = ON')
    for (let i = from; i < set.length; i++) {
      const migration = set[i]!
      file = migration.name
      db.exec(migration.sql)
      if (!db.inTransaction) throw new Error()
      db.prepare('INSERT INTO schema_migrations (version,name,applied_at,app_version) VALUES (?,?,?,?)')
        .run(i + 1, file, new Date().toISOString(), APP_VERSION)
    }
    seed?.()
    const failures = db.pragma('foreign_key_check') as { table: string }[]
    if (failures.length) {
      violations = failures.map(row => row.table).join(', ')
      throw new Error(violations)
    }
    db.exec('COMMIT')
  } catch (error) {
    if (path) migrationFailure(db, file, path, error, violations)
    // Setup has no installed database or backup. The caller discards this private file.
    if (db.inTransaction) db.exec('ROLLBACK')
    throw error
  }
}

import Database from 'better-sqlite3'
import { drizzle } from 'drizzle-orm/better-sqlite3'
import { errorCode, StartupError } from '../i18n'

export type Sqlite = Database.Database
// Drizzle transactions share a session with their parent but expose no $client.
// Associate the session with its native connection to check transaction state without SQL.
const connections = new WeakMap<object, Sqlite>()
export function connect(client: Sqlite) {
  const db = drizzle({ client, paramsInErrors: false })
  connections.set(db._.session, client)
  return db
}

export function inTransaction(db: Pick<Db, '_'>) {
  return connections.get(db._.session)?.inTransaction === true
}

export type Db = ReturnType<typeof connect>

export function open(path: string, readonly: boolean, timeout = 5000) {
  return new Database(path, { readonly, fileMustExist: true, timeout })
}

export function withReader<T>(path: string, read: (db: Sqlite) => T, timeout?: number) {
  const db = open(path, true, timeout)
  try { return read(db) } finally { db.close() }
}

export function accessError(error: unknown, path: string) {
  if (error instanceof StartupError) return error
  if (errorCode(error).startsWith('SQLITE_BUSY')) return new StartupError('db.busy')
  return new StartupError('db.unreadable', { path })
}

// SQLite may return BUSY immediately when changing journal modes.
function switchToWal(db: Sqlite, timeout: number) {
  const until = performance.now() + timeout
  do {
    try {
      if (db.pragma('journal_mode = WAL', { simple: true }) === 'wal') return
      break
    } catch (error) {
      if (!errorCode(error).startsWith('SQLITE_BUSY')) throw error
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 50)
    }
  } while (performance.now() < until)
  throw new StartupError('db.busy')
}

export function lock(path: string, timeout = 5000) {
  let db
  try {
    db = open(path, false, timeout)
    switchToWal(db, timeout)
    db.pragma('foreign_keys = ON')
    db.pragma('synchronous = FULL')
    db.exec('BEGIN IMMEDIATE')
    return db
  } catch (error) {
    db?.close()
    throw accessError(error, path)
  }
}

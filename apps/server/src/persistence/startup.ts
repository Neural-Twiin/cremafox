import { lstatSync } from 'node:fs'
import { join } from 'node:path'
import { backup, type BackupOptions } from './backup'
import { inspect, preflight } from './inspect'
import { migrate, type Migration } from './migrations'
import { accessError, connect, lock, type Sqlite } from './open'

interface StartOptions extends BackupOptions {
  afterInspect?: () => void
  onOpenReadWrite?: (db: Sqlite) => void
}

export function startup(dir: string, set: Migration[], opts: StartOptions = {}) {
  const path = join(dir, 'crema.sqlite')
  if (!lstatSync(path, { throwIfNoEntry: false })) return null
  preflight(path, set, false, opts.timeout)
  opts.afterInspect?.()
  const db = lock(path, opts.timeout)
  try {
    opts.onOpenReadWrite?.(db)
    const rows = inspect(db, set)
    if (rows.length === set.length) db.exec('ROLLBACK')
    else migrate(db, set, rows.length, backup(path, rows, opts))
    return connect(db)
  } catch (error) {
    // Closing also rolls back inspection/backup failures before any migration ran.
    db.close()
    throw accessError(error, path)
  }
}

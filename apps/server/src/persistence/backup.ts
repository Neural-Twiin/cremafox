import { linkSync, mkdirSync, readdirSync, unlinkSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { isDeepStrictEqual } from 'node:util'
import { APP_VERSION } from '../version'
import { errorCode, StartupError, say } from '../i18n'
import { privateFile, syncPath } from '../storage/files'
import { history } from './inspect'
import { withReader } from './open'

export interface BackupOptions {
  now?: () => number
  fsyncDir?: typeof syncPath
  beforeVacuum?: () => void
  afterVacuum?: () => void
  log?: (message: string) => void
  timeout?: number
}

export const backupName = /^crema-schema\d+-before-[0-9A-Za-z.+-]+-(\d{8}T\d{9}Z)\.sqlite$/
function nextTime(dir: string, now: number) {
  let next = now
  for (const name of readdirSync(dir)) {
    const stamp = backupName.exec(name)?.[1]
    if (!stamp) continue
    const ms = Date.parse(stamp.replace(/(....)(..)(..)T(..)(..)(..)(...)/, '$1-$2-$3T$4:$5:$6.$7'))
    if (Number.isFinite(ms)) next = Math.max(next, ms + 1)
  }
  return next
}

function publish(temp: string, dir: string, version: number, now: number) {
  const start = nextTime(dir, now)
  for (let i = 0; i < 1000; i++) {
    const stamp = new Date(start + i).toISOString().replace(/[-:.]/g, '')
    const path = join(dir, `crema-schema${version}-before-${APP_VERSION}-${stamp}.sqlite`)
    try {
      linkSync(temp, path)
      return path
    } catch (error) {
      if (errorCode(error) !== 'EEXIST' || i === 999) throw error
    }
  }
  throw new Error()
}

// Caller holds the writer lock. VACUUM needs a separate connection with no transaction.
export function backup(source: string, rows: ReturnType<typeof history>, opts: BackupOptions = {}) {
  const root = dirname(source)
  const path = join(root, 'backups')
  const sync = opts.fsyncDir ?? syncPath
  try {
    mkdirSync(path, { recursive: true, mode: 0o700 })
    sync(root)
    const temp = privateFile(join(path, '.backup-'))
    let saved
    try {
      opts.beforeVacuum?.()
      withReader(source, db => db.prepare('VACUUM INTO ?').run(temp), opts.timeout)
      opts.afterVacuum?.()
      withReader(temp, copy => {
        if (copy.pragma('integrity_check', { simple: true }) !== 'ok' || !isDeepStrictEqual(rows, history(copy))) {
          throw new Error('Invalid backup')
        }
      }, opts.timeout)
      syncPath(temp)
      saved = publish(temp, path, rows.length, (opts.now ?? Date.now)())
    } finally {
      unlinkSync(temp)
    }
    sync(path)
    const log = opts.log ?? console.error
    log(say('backup.saved', { path: saved }))
    return saved
  } catch (error) {
    throw new StartupError('backup.failed', { path, reason: errorCode(error) })
  }
}

import { randomBytes } from 'node:crypto'
import { closeSync, openSync, readFileSync, realpathSync, statSync, unlinkSync, writeSync } from 'node:fs'
import { join } from 'node:path'
import { errorCode, say, StartupError } from '../i18n'
import { isMount } from './mountinfo'

const system = {
  realpath: realpathSync,
  stat: statSync,
  mountinfo: () => readFileSync('/proc/self/mountinfo', 'utf8'),
  open: (path: string) => openSync(path, 'wx', 0o600),
  write: (fd: number) => writeSync(fd, '1'),
}

export function runStorageChecks(env: NodeJS.ProcessEnv = process.env, fs = system, log = console.error) {
  if (!env.DATA_DIR) throw new StartupError('storage.data_dir_unset')
  let path = env.DATA_DIR
  let owner: number
  try {
    path = fs.realpath(path)
    const stat = fs.stat(path)
    if (!stat.isDirectory()) throw new Error()
    owner = stat.uid
  } catch {
    throw new StartupError('storage.data_dir_missing', { path })
  }
  if (env.CREMA_DEV_ALLOW_UNMOUNTED_DATA === '1') log(say('storage.dev_unmounted_warning', { path }))
  else {
    try {
      if (!isMount(path, fs.mountinfo())) throw new Error()
    } catch {
      throw new StartupError('storage.not_mounted', { path })
    }
  }
  const probe = join(path, '.probe-' + randomBytes(8).toString('hex'))
  try {
    const fd = fs.open(probe)
    try {
      if (fs.write(fd) !== 1) throw new Error()
    } finally {
      try { closeSync(fd) } finally { unlinkSync(probe) }
    }
  } catch (error) {
    const reason = errorCode(error)
    if (reason === 'EROFS') throw new StartupError('storage.read_only', { path })
    throw new StartupError('storage.not_writable', { path, uid: process.getuid!(), owner, reason })
  }
  return path
}

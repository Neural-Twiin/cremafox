import { closeSync, fsyncSync, openSync } from 'node:fs'
import { randomBytes } from 'node:crypto'
import { errorCode } from '../i18n'

export function privateFile(prefix: string) {
  for (;;) {
    const file = prefix + randomBytes(8).toString('hex') + '.tmp'
    try {
      closeSync(openSync(file, 'wx', 0o600))
      return file
    } catch (error) {
      if (errorCode(error) !== 'EEXIST') throw error
    }
  }
}

export function syncPath(path: string) {
  const fd = openSync(path, 'r')
  try { fsyncSync(fd) } finally { closeSync(fd) }
}

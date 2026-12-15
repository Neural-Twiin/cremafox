import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { buildSync } from 'esbuild'
import { onTestFinished } from 'vitest'
import { options } from '../../esbuild.options.js'
import { prod } from '../fixtures/db'

export const root = resolve(import.meta.dirname, '../..')
export const password = 'pw-123456789'
export const reset = ['reset-password','--password-stdin']
export const setup = (name = 'Maison', user = 'chef') =>
  ['setup', '--household', name, '--username', user, '--password-stdin']

export function buildForTest(entry: string, set = prod) {
  const base = join(root, 'test-build')
  mkdirSync(base, { recursive: true })
  const out = mkdtempSync(join(base, 'test-'))
  onTestFinished(() => rmSync(out, { recursive: true, force: true }))
  mkdirSync(join(out, 'migrations'))
  for (const file of set) writeFileSync(join(out, 'migrations', file.name), file.sql)
  const outfile = join(out, 'entry.js')
  buildSync({ ...options(), entryPoints: [join(root, entry + '.ts')], outfile })
  return outfile
}

export function env(dir: string, overrides: NodeJS.ProcessEnv = {}) {
  return { ...process.env, DATA_DIR: dir, CREMA_DEV_ALLOW_UNMOUNTED_DATA: '1',
    SESSION_SECRET: 'test'.repeat(10), PORT: undefined, ...overrides }
}
export function run(entry: string, dir: string, args: string[] = [], input = password, overrides?: NodeJS.ProcessEnv) {
  return spawnSync(process.execPath, [entry, ...args], {
    input, env: env(dir, overrides), encoding: 'utf8', timeout: 15000, killSignal: 'SIGKILL',
  })
}

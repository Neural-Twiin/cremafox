import { readdirSync, realpathSync, statSync, symlinkSync, openSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test } from 'vitest'
import { runStorageChecks } from '../src/storage/checks'
import { isMount } from '../src/storage/mountinfo'
import { loadConfig } from '../src/config'
import { tempDir } from './fixtures/db'

test('AC9 mountinfo escapes, bind mount, nested path and symlink', () => {
  const root = tempDir()
  const link = join(root, 'alias')
  symlinkSync(root, link)
  const info = `21 1 8:1 /bind ${root} rw - ext4 /dev/a rw\n22 1 8:1 / /some\\040space rw - ext4 /dev/b rw`
  expect(isMount('/some space', info)).toBe(true)
  expect(isMount(link, info)).toBe(false)
  const fs = { stat: statSync, realpath: realpathSync, mountinfo: () => info,
    open: (file: string) => openSync(file, 'wx'), write: () => 1 }
  expect(runStorageChecks({ DATA_DIR: link }, fs)).toBe(root)
  for (const reason of ['EACCES', 'EPERM', 'EROFS']) {
    const write = () => { throw Object.assign(new Error(), { code: reason }) }
    expect(() => runStorageChecks({ DATA_DIR: root }, { ...fs, write })).toThrow(
      reason === 'EROFS' ? /storage.read_only/ : new RegExp(`storage.not_writable.*uid ${process.getuid!()}.*owner ${statSync(root).uid}`))
    expect(readdirSync(root)).toEqual(['alias'])
  }
})
test('AC9 storage checks in order and development warning', () => {
  const dir = tempDir()
  for (const DATA_DIR of ['', undefined]) expect(() => runStorageChecks({ DATA_DIR })).toThrow('storage.data_dir_unset')
  for (const DATA_DIR of [join(dir, 'missing'), import.meta.filename]) {
    expect(() => runStorageChecks({ DATA_DIR })).toThrow('storage.data_dir_missing')
  }
  expect(() => runStorageChecks({ DATA_DIR: dir })).toThrow('storage.not_mounted')
  const logs: string[] = []
  runStorageChecks({ DATA_DIR: dir, CREMA_DEV_ALLOW_UNMOUNTED_DATA: '1' }, undefined, line => logs.push(line))
  expect(logs[0]).toContain('storage.dev_unmounted_warning')
  expect(readdirSync(dir)).toEqual([])
})
test('AC25 port and session secret', () => {
  for (const SESSION_SECRET of [undefined, 'a'.repeat(31)]) {
    expect(() => loadConfig({ SESSION_SECRET })).toThrow('config.session_secret_missing')
  }
  const env = { SESSION_SECRET: 'a'.repeat(32) }
  for (const PORT of ['abc','0','70000','3.5','', '1e3']) {
    expect(() => loadConfig({ ...env, PORT })).toThrow('config.port_invalid')
  }
  expect(loadConfig(env).port).toBe(3000)
})

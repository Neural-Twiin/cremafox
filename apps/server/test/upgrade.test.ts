import { existsSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import Database from 'better-sqlite3'
import { expect, test } from 'vitest'
import { history } from '../src/persistence/inspect'
import { connect, open, withReader } from '../src/persistence/open'
import { startup } from '../src/persistence/startup'
import { checksum, createSetupDb, extra, file, logicalDump, prod, seed, tempDir, upgrade } from './fixtures/db'
import { shot } from './fixtures/entities'
import { buildForTest, run, setup } from './harness/build-for-test'

function configured() {
  const dir = tempDir()
  const result = run(buildForTest('src/cli'), dir, setup())
  expect(result.status, result.stderr).toBe(0)
  const db = connect(open(file(dir), false))
  const owner = db.$client.prepare('SELECT id FROM households').pluck().get() as string
  seed(db, owner)
  db.$client.close()
  return dir
}
function backupPath(dir: string) {
  const copies = readdirSync(join(dir,'backups'))
  expect(copies).toHaveLength(1)
  return join(dir, 'backups', copies[0]!)
}
const dump = (dir: string) => withReader(file(dir), logicalDump)
function verifyOriginal(path: string) {
  withReader(path, db => {
    expect(history(db).at(-1)?.version).toBe(prod.length)
    expect(db.pragma('integrity_check', { simple: true })).toBe('ok')
    expect(db.prepare('SELECT shots.id FROM shots JOIN ratings ON ratings.shot_id=shots.id JOIN favourites ON favourites.shot_id=shots.id').pluck().all()).toEqual([shot.id])
  })
}

test('AC14 A1–2 failed chain rolls back both migrations and preserves backup', () => {
  const dir = configured()
  const before = dump(dir)
  const fail = extra('test_fail', "UPDATE shots SET note='changed'; INSERT INTO missing VALUES (1);", 2)
  const result = run(buildForTest('src/main', [...upgrade,fail]), dir)
  expect(result.status, result.stderr).toBe(1)
  expect(result.stderr).toMatch(/migration.failed.*test_fail.sql.*missing.*database is unchanged.*previous image can keep running/)
  expect(dump(dir)).toEqual(before)
  const path = backupPath(dir)
  expect(result.stderr).toContain(path)
  verifyOriginal(path)
  verifyOriginal(file(dir))
}, 15000)

test('AC14 A3 SIGKILL after first statement preserves old schema and S1', () => {
  const dir = configured()
  const before = dump(dir)
  const kill = extra('test_kill', 'CREATE TABLE test_kill_marker(x); SELECT crema_test_kill();')
  const result = run(buildForTest('test/harness/kill-in-migration', [...prod, kill]), dir)
  expect(result.error).toBeUndefined()
  expect(result.signal, result.stderr).toBe('SIGKILL')
  startup(dir, prod)!.$client.close()
  expect(dump(dir)).toEqual(before)
  verifyOriginal(file(dir))
  verifyOriginal(backupPath(dir))
}, 15000)

test('AC14 A5 old image refuses newer schema without writing', () => {
  const dir = configured()
  startup(dir, upgrade, { log() {} })!.$client.close()
  const before = checksum(file(dir))
  const result = run(buildForTest('src/main'), dir)
  expect(result.status).toBe(1)
  expect(result.stderr).toMatch(/db.schema_newer.*newer image or restore a backup by hand.*Manual restore/)
  for (const text of ['schema ' + upgrade.length, 'schema ' + prod.length, join(dir,'backups')]) {
    expect(result.stderr).toContain(text)
  }
  expect(checksum(file(dir))).toBe(before)
  verifyOriginal(backupPath(dir))
}, 15000)

test.each([
  ["UPDATE shots SET note='late';", 'late'],
  ['INSERT INTO no_such_table VALUES (1);', 'early'],
])('AC8 lost transaction with %s reports partial upgrade', (tail, note) => {
  const dir = configured()
  const set = [...prod, extra('broken', "UPDATE shots SET note='early'; COMMIT; " + tail)]
  const result = run(buildForTest('src/main', set), dir)
  expect(result.status).toBe(1)
  expect(result.stderr).toMatch(/migration.ended_transaction.*broken.sql.*may be partly upgraded.*Do not start the previous image.*Restore.*Manual restore/)
  expect(result.stderr).toContain(backupPath(dir))
  expect(result.stderr).not.toMatch(/unchanged|migration.failed/)
  expect(withReader(file(dir), db => db.prepare('SELECT note FROM shots').pluck().get())).toBe(note)
}, 15000)

test('AC6 backup failure exits before the first migration', () => {
  const dir = configured()
  writeFileSync(join(dir,'backups'), 'occupied')
  const before = dump(dir)
  const result = run(buildForTest('src/main', upgrade), dir)
  expect(result.status).toBe(1)
  expect(result.stderr).toContain('backup.failed')
  expect(result.stderr).toContain(join(dir,'backups'))
  expect(dump(dir)).toEqual(before)
  expect(readdirSync(dir).some(path => path.endsWith('.tmp'))).toBe(false)
}, 15000)

test('AC13 rejects missing household, foreign file, garbage and mismatched history', () => {
  const server = buildForTest('src/main')
  for (const mode of ['empty','foreign','garbage','drift']) {
    const dir = tempDir()
    if (mode === 'empty') createSetupDb(dir).$client.exec('DELETE FROM logins; DELETE FROM households').close()
    if (mode === 'foreign') new Database(file(dir)).exec('CREATE TABLE x(y)').close()
    if (mode === 'garbage') writeFileSync(file(dir), 'not sqlite at all')
    if (mode === 'drift') createSetupDb(dir).$client.exec("UPDATE schema_migrations SET name='different'").close()
    const code = mode === 'drift' ? 'db.schema_mismatch' : mode === 'garbage' ? 'db.unreadable' : 'db.not_from_setup'
    const before = checksum(file(dir))
    expect(() => startup(dir, prod)).toThrow(code)
    const result = run(server, dir)
    expect(result.status).toBe(1)
    expect(result.stderr).toContain(code)
    if (mode === 'empty') expect(result.stderr).toMatch(/not created by crema setup.*Move it aside.*\n.*Déplacez/)
    expect(checksum(file(dir))).toBe(before)
    expect(existsSync(join(dir,'backups'))).toBe(false)
  }
}, 15000)

test('AC25 invalid configuration refuses before creating or upgrading data', () => {
  const server = buildForTest('src/main', upgrade)
  for (const empty of [true,false]) {
    const dir = tempDir()
    if (!empty) createSetupDb(dir).$client.close()
    const before = empty ? null : dump(dir)
    for (const overrides of [{ SESSION_SECRET: undefined }, { SESSION_SECRET: 'a'.repeat(31) },
      ...['abc','0','70000','3.5'].map(PORT => ({ PORT }))]) {
      const result = run(server, dir, [], '', overrides)
      expect(result.status).toBe(1)
      expect(result.stderr).toContain('PORT' in overrides ? 'config.port_invalid' : 'config.session_secret_missing')
      expect(existsSync(join(dir,'backups'))).toBe(false)
      expect(empty ? existsSync(file(dir)) : dump(dir)).toEqual(empty ? false : before)
    }
  }
}, 30000)

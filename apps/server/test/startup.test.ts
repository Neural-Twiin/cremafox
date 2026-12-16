import { existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test } from 'vitest'
import { backup, backupName } from '../src/persistence/backup'
import { history } from '../src/persistence/inspect'
import { migrationFailure } from '../src/persistence/migrations'
import { open, withReader } from '../src/persistence/open'
import { startup } from '../src/persistence/startup'
import { checksum, createSetupDb, extra, file, logicalDump, prod, seed, tempDir, upgrade } from './fixtures/db'
import { shot } from './fixtures/entities'

function setup() {
  const dir = tempDir()
  const db = createSetupDb(dir)
  seed(db)
  db.$client.close()
  return dir
}
const dump = (dir: string) => withReader(file(dir), logicalDump)
const copies = (dir: string) => readdirSync(join(dir, 'backups')).map(name => join(dir, 'backups', name))
const log = () => {}
const start = (dir: string, set = prod) => startup(dir, set, { log })!.$client.close()
const newer = [...upgrade, extra('next', 'CREATE TABLE another (id TEXT);', 2)]

test('AC4 AC15 restart leaves WAL file and history identical, no backup', () => {
  const dir = setup()
  const db = startup(dir, prod)!.$client
  expect(db.pragma('journal_mode', { simple: true })).toBe('wal')
  expect(db.pragma('foreign_keys', { simple: true })).toBe(1)
  const before = history(db)
  db.close()
  const hash = checksum(file(dir))
  start(dir)
  expect(checksum(file(dir))).toBe(hash)
  expect(withReader(file(dir), history)).toEqual(before)
  expect(existsSync(join(dir, 'backups'))).toBe(false)
})

test('AC5.1 recheck skips a completed upgrade and its backup', () => {
  const dir = setup()
  startup(dir, upgrade, { log, afterInspect: () => start(dir, upgrade) })!.$client.close()
  expect(withReader(file(dir), history)).toHaveLength(upgrade.length)
  expect(copies(dir)).toHaveLength(1)
})

test.each([
  ['pending newer', upgrade, newer, 'db.schema_newer'],
  ['pending divergent', upgrade, [...prod, extra('other', 'SELECT 1;')], 'db.schema_mismatch'],
  ['current newer', prod, upgrade, 'db.schema_newer'],
  ['current drift', prod, null, 'db.schema_mismatch'],
] as const)('AC5.2,3,6 refuses %s after inspection', (_, set, winner, code) => {
  const dir = setup()
  let committed
  function afterInspect() {
    if (winner) start(dir, [...winner])
    else open(file(dir), false).exec("UPDATE schema_migrations SET name='0001_renamed' WHERE version=1").close()
    committed = dump(dir)
  }
  expect(() => startup(dir, [...set], { afterInspect })).toThrow(code)
  expect(dump(dir)).toEqual(committed)
})

test('AC5.4,7 AC14 A4 upgrade backs up the locked version and blocks concurrent inserts', () => {
  const dir = setup()
  const before = dump(dir)
  let intermediate: ReturnType<typeof dump>
  function beforeVacuum() {
    const writer = open(file(dir), false, 100)
    try {
      expect(() => writer.exec("INSERT INTO shots (id) VALUES ('busy')"))
        .toThrowError(expect.objectContaining({ code: 'SQLITE_BUSY' }))
    } finally { writer.close() }
  }
  startup(dir, newer, { log, afterInspect() {
    startup(dir, upgrade, { log, beforeVacuum })!.$client.close()
    intermediate = dump(dir)
  } })!.$client.close()
  expect(copies(dir)).toHaveLength(2)
  for (const copy of copies(dir)) {
    expect(copy.split('/').pop()).toMatch(backupName)
    withReader(copy, db => {
      const version = history(db).at(-1)!.version
      expect(copy).toContain(`schema${version}-before-0.1.0-`)
      expect(db.pragma('integrity_check', { simple: true })).toBe('ok')
      expect(logicalDump(db)).toEqual(version === prod.length ? before : intermediate)
    })
  }
  expect(withReader(file(dir), history)).toHaveLength(newer.length)
})
test('AC14 A4 one successful upgrade retains S1 and the pre-upgrade copy', () => {
  const dir = setup()
  const before = dump(dir)
  const db = startup(dir, upgrade, { log })!.$client
  expect(history(db).at(-1)?.version).toBe(prod.length+1)
  expect(db.prepare('SELECT id, note, extra FROM shots').get()).toEqual({ id: shot.id, note: 'ok', extra: null })
  db.close()
  expect(copies(dir)).toHaveLength(1)
  expect(withReader(copies(dir)[0]!, logicalDump)).toEqual(before)
})

for (const mode of ['delete','wal']) for (const set of [prod, upgrade]) {
  test(`AC5.8 busy ${mode} pending=${set !== prod} before migration`, () => {
    const dir = setup()
    if (mode === 'wal') start(dir)
    const db = open(file(dir), false)
    const before = logicalDump(db)
    db.exec('BEGIN IMMEDIATE')
    try {
      expect(() => startup(dir, set, { timeout: 200 })).toThrow(/^\[db.busy\][^]*\n\[db.busy\]/)
      expect(existsSync(join(dir, 'backups'))).toBe(false)
      expect(db.pragma('journal_mode', { simple: true })).toBe(mode)
      expect(logicalDump(db)).toEqual(before)
    } finally { db.exec('ROLLBACK').close() }
    start(dir, set)
  })
}

test('AC6 backup path blocked and first directory sync fails before migration', () => {
  for (const blocked of [true,false]) {
    const dir = setup()
    const before = dump(dir)
    if (blocked) writeFileSync(join(dir, 'backups'), '')
    const fsyncDir = (path: string) => { if (path === dir) throw new Error() }
    expect(() => startup(dir, upgrade, blocked ? {} : { fsyncDir })).toThrow(/backup.failed.*backups/)
    expect(dump(dir)).toEqual(before)
    expect(readdirSync(dir).some(name => name.endsWith('.tmp'))).toBe(false)
    if (!blocked) {
      expect(copies(dir)).toHaveLength(0)
      start(dir, upgrade)
      expect(copies(dir)).toHaveLength(1)
    }
  }
})

test.each([0, 3600000])('AC6a monotone timestamps after clock setback %i, private cleanup', delta => {
  const dir = setup()
  start(dir)
  const root = join(dir, 'backups')
  mkdirSync(root)
  const db = open(file(dir), false)
  const rows = history(db)
  const t = Date.UTC(2026,1,1)
  const save = (now: number) => db.transaction(() => backup(file(dir), rows, { log, now: () => now })).immediate()
  const first = save(t)
  const hash = checksum(first)
  db.exec("INSERT INTO shots SELECT 'S2',created_at,person_id,bag_id,grinder_id,grind,dose_g,yield_g,time_s,note,NULL,2 FROM shots")
  const second = save(t - delta)
  db.close()
  expect(second).toBe(first.replace('000Z.', '001Z.'))
  expect(checksum(first)).toBe(hash)
  for (const copy of [first,second]) withReader(copy, db => {
    expect(db.pragma('integrity_check', { simple: true })).toBe('ok')
    expect(db.prepare('SELECT count(*) FROM shots').pluck().get()).toBe(copy === first ? 1 : 2)
  })
  const planted = join(root, '.backup-0123456789abcdef.tmp')
  writeFileSync(planted, 'other')
  expect(() => startup(dir, upgrade, { afterVacuum() { throw new Error() } })).toThrow('backup.failed')
  expect(copies(dir).sort()).toEqual([first, second, planted].sort())
})

test('AC8 foreign key failure rolls back and rollback failure quotes original error', () => {
  const dir = setup()
  const before = dump(dir)
  expect(() => startup(dir, [...prod, extra('fk', "UPDATE shots SET bag_id='missing';")], { log }))
    .toThrow(/migration.foreign_key_violation.*shots.*unchanged/)
  expect(dump(dir)).toEqual(before)
  expect(() => migrationFailure({ inTransaction: true, exec() { throw new Error() } },
    'test_fail.sql', 'copy.sqlite', new Error('initial fault'))).toThrow(/migration.rollback_failed.*initial fault.*copy.sqlite/)
})

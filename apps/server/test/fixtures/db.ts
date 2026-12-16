import { createHash } from 'node:crypto'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import Database from 'better-sqlite3'
import { onTestFinished } from 'vitest'
import { connect, type Db } from '../../src/persistence/open'
import { migrate, readMigrations } from '../../src/persistence/migrations'
import { createHousehold } from '../../src/persistence/repositories/households'
import * as t from '../../src/persistence/schema'
import * as f from './entities'

export const prod = readMigrations(join(import.meta.dirname, '../../migrations'))
export const upgrade = [...prod, extra('test_ok', "ALTER TABLE shots ADD COLUMN extra TEXT; UPDATE shots SET note='ok';")]
export function extra(name: string, sql: string, offset = 1) {
  return { name: String(prod.length + offset).padStart(4,'0') + '_' + name + '.sql', sql }
}
export function tempDir() {
  const dir = mkdtempSync(join(tmpdir(), 'crema-'))
  onTestFinished(() => rmSync(dir, { recursive: true, force: true }))
  return dir
}
export const checksum = (file: string) => createHash('sha256').update(readFileSync(file)).digest('hex')
export const file = (dir: string) => join(dir, 'crema.sqlite')
export function createSetupDb(dir = tempDir(), set = prod, login = f.login) {
  const db = connect(new Database(file(dir)))
  onTestFinished(() => { db.$client.close() })
  db.$client.exec('PRAGMA foreign_keys = ON; BEGIN IMMEDIATE')
  migrate(db.$client, set, 0, undefined, () => createHousehold(db, f.household, login))
  return db
}
export function seed(db: Db, householdId = f.household.id) {
  db.insert(t.people).values({ ...f.person, householdId, creationKey: f.id() }).run()
  db.insert(t.grinders).values({ ...f.grinder, householdId }).run()
  db.insert(t.coffees).values({ ...f.coffee, householdId }).run()
  db.insert(t.bags).values(f.bag).run()
  // Use explicit original columns so this fixture also works before migration 0003.
  db.$client.prepare(`INSERT INTO shots (id,created_at,person_id,bag_id,grinder_id,grind,dose_g,yield_g,time_s,note)
    VALUES (@id,@createdAt,@personId,@bagId,@grinderId,@grind,@doseG,@yieldG,@timeS,@note)`).run(f.shot)
  db.$client.prepare(`INSERT INTO ratings (id,created_at,shot_id,taste,strength,overall)
    VALUES (@id,@createdAt,@shotId,@taste,@strength,@overall)`).run({ ...f.rating, id: f.id() })
  if (db.$client.prepare('SELECT max(version) FROM schema_migrations').pluck().get() as number >= 3) {
    db.$client.exec("UPDATE shots SET seq=1; UPDATE ratings SET op_id='legacy'||shot_id")
  }
  db.insert(t.suggestions).values({ ...f.adjust, id: f.id() }).run()
  db.insert(t.favourites).values(f.favourite).run()
}
export { logicalDump } from '../harness/snapshot'

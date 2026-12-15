import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { expect, test } from 'vitest'
import { createApp } from '../src/app'
import { verifyPassword } from '../src/auth/password'
import { withReader } from '../src/persistence/open'
import { startup } from '../src/persistence/startup'
import { checksum, createSetupDb, file, logicalDump, prod, tempDir, upgrade } from './fixtures/db'
import { client, failure, secret, staticRoot } from './fixtures/api'
import { buildForTest, password, reset, run, setup } from './harness/build-for-test'

const old = { username: 'chef', password }
const changed = { username: 'chef', password: 'replacement password' }
async function configured() {
  const dir = tempDir()
  const cli = buildForTest('src/cli')
  expect(run(cli, dir, setup()).status).toBe(0)
  const db = startup(dir, prod)!
  const api = client(createApp({ db, secret, staticRoot }))
  const cookies = [await api.signIn(old), await api.signIn(old)]
  return { dir, cli, db, cookies, ...api }
}

test('AC17 atomic reset revokes all cookies and only the new password works', async () => {
  const { db, cli, dir, request, cookies, signIn } = await configured()
  const result = run(cli, dir, reset, changed.password)
  expect(result.status).toBe(0)
  expect(result.stdout).toContain('chef')
  expect(result.stderr + result.stdout).not.toContain(changed.password)
  for (const cookie of cookies) await failure(await request('/api/session', cookie), 401, 'unauthenticated')
  await signIn(changed)
  await failure(await request('/api/auth/login', '', old), 401, 'invalid_credentials')
  db.$client.close()
}, 20000)

test('AC5.5 reset after inspection is fully included in upgrade backup', async () => {
  const { db, cli, dir } = await configured()
  db.$client.close()
  const upgraded = startup(dir, upgrade, {
    log() {},
    afterInspect() { expect(run(cli, dir, reset, changed.password).status).toBe(0) },
  })!
  const folder = join(dir,'backups')
  const files = readdirSync(folder)
  expect(files).toHaveLength(1)
  const stored = withReader(join(folder,files[0]!), copy => {
    expect(copy.prepare('SELECT * FROM sessions').all()).toEqual([])
    return copy.prepare('SELECT password_hash FROM logins').pluck().get() as string
  })
  expect(await verifyPassword(changed.password, stored)).toBe(true)
  await client(createApp({ db: upgraded, staticRoot, secret })).signIn(changed)
  upgraded.$client.close()
}, 20000)

test('AC17 refuses absent, wrong version and household-less DB without migrations', () => {
  const cli = buildForTest('src/cli')
  expect(run(cli, tempDir(), reset).stderr).toContain('reset.no_db')
  for (const mode of ['older','newer','missing']) {
    const dir = tempDir()
    const db = createSetupDb(dir, mode === 'newer' ? upgrade : prod)
    if (mode === 'missing') db.$client.exec('DELETE FROM logins; DELETE FROM households')
    db.$client.close()
    const before = checksum(file(dir))
    const result = run(mode === 'older' ? buildForTest('src/cli', upgrade) : cli, dir, reset)
    expect(result.status).toBe(1)
    expect(result.stderr).toContain(mode === 'missing' ? 'db.not_from_setup' : 'reset.schema_differs')
    expect(checksum(file(dir))).toBe(before)
    expect(existsSync(join(dir,'backups'))).toBe(false)
  }
}, 15000)

test('AC17 reset rechecks version after upgrade commits, leaves hash and sessions intact', async () => {
  const { dir, db } = await configured()
  db.$client.close()
  const SNAPSHOT = join(tempDir(), 'dump')
  const WINNER = join(dirname(buildForTest('src/main', upgrade)), 'migrations')
  const result = run(buildForTest('test/harness/reset-after-inspect'), dir, reset, changed.password, { WINNER, SNAPSHOT })
  expect(result.status).toBe(1)
  expect(result.stderr).toContain('reset.schema_differs')
  expect(withReader(file(dir), logicalDump)).toEqual(JSON.parse(readFileSync(SNAPSHOT, 'utf8')))
}, 20000)

test('AC17 reset refuses busy lock, no writes', () => {
  const dir = tempDir()
  const db = createSetupDb(dir).$client
  const before = logicalDump(db)
  db.exec('BEGIN IMMEDIATE')
  try {
    const result = run(buildForTest('test/harness/reset-after-inspect'), dir, reset)
    expect(result.status).toBe(1)
    expect(result.stderr).toContain('db.busy')
    expect(logicalDump(db)).toEqual(before)
  } finally { db.exec('ROLLBACK') }
}, 15000)

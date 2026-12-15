import { spawn, spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { expect, test } from 'vitest'
import { createApp } from '../src/app'
import { verifyPassword } from '../src/auth/password'
import { startup } from '../src/persistence/startup'
import { withReader } from '../src/persistence/open'
import { checksum, file, prod, tempDir, upgrade } from './fixtures/db'
import { client, staticRoot, secret } from './fixtures/api'
import { buildForTest, env, password, root, run, setup, reset } from './harness/build-for-test'

const hash = (dir: string) => withReader(file(dir), db =>
  db.prepare('SELECT password_hash FROM logins').pluck().get() as string)

test('AC12.1–3 AC24 setup is private and refuses repeats from either build', async () => {
  const cli = buildForTest('src/cli')
  const dir = tempDir()
  const result = run(cli, dir, setup())
  expect(result.status, result.stderr).toBe(0)
  expect(result.stdout).toMatch(/Start \(or restart\) the server.*\n.*Démarrez/)
  for (const value of [password, secret]) expect(result.stdout + result.stderr).not.toContain(value)
  expect(readdirSync(dir)).toEqual(['crema.sqlite'])
  expect(await verifyPassword(password, hash(dir))).toBe(true)
  expect(withReader(file(dir), db => db.prepare('SELECT name FROM households').pluck().all())).toEqual(['Maison'])
  const before = checksum(file(dir))
  for (const build of [cli, buildForTest('src/cli', upgrade)]) {
    const again = run(build, dir, setup('Other','two'), 'second-password')
    expect(again.status).toBe(1)
    expect(again.stderr).toContain('setup.db_exists')
    expect(checksum(file(dir))).toBe(before)
    expect(readdirSync(dir)).toEqual(['crema.sqlite'])
  }
  const db = startup(dir, prod)!
  expect(await (await createApp({ db, secret, staticRoot }).request('/healthz')).json()).toEqual({ status: 'ok' })
  db.$client.close()
}, 15000)

test('AC12.4 SIGKILL before link leaves a private file, re-run preserves it', () => {
  const dir = tempDir()
  const killed = run(buildForTest('test/harness/setup-before-link'), dir, setup(), password, { ACTION: 'kill' })
  expect(killed.error).toBeUndefined()
  expect(killed.signal).toBe('SIGKILL')
  expect(readdirSync(dir)).toEqual([expect.stringMatching(/^crema\.sqlite\.setup-[a-f0-9]{16}\.tmp$/)])
  const temp = join(dir, readdirSync(dir)[0]!)
  const before = checksum(temp)
  const retry = run(buildForTest('src/cli'), dir, setup())
  expect(retry.status).toBe(0)
  expect(retry.stderr).toContain('setup.leftover_temp')
  expect(retry.stderr).toContain(temp)
  expect(retry.stderr).toContain('safe to delete when no setup is running')
  expect(checksum(temp)).toBe(before)
  expect(readdirSync(dir)).toHaveLength(2)
  startup(dir, prod)!.$client.close()
}, 15000)

test('AC12.5 refuses orphaned sidecars', () => {
  const cli = buildForTest('src/cli')
  for (const suffix of ['-wal','-shm','-journal']) {
    const dir = tempDir()
    writeFileSync(file(dir) + suffix, 'orphan')
    const result = run(cli, dir, setup())
    expect(result.status).toBe(1)
    expect(result.stderr).toContain('setup.sidecar_exists')
    expect(result.stderr).toContain(file(dir) + suffix)
    expect(readdirSync(dir)).toEqual(['crema.sqlite' + suffix])
  }
})

test('AC12.6 invalid and missing input leaves directory empty', () => {
  const cli = buildForTest('src/cli')
  for (const [args, input, code] of [
    [setup(' '), password, 'setup.household_invalid'], [setup('a'.repeat(61)), password, 'setup.household_invalid'],
    [setup('OK','  '), password, 'setup.username_invalid'], [setup(), 'short', 'password.length'],
    [setup(), '', 'password.empty'], [['setup'], '', 'cli.usage'], [['other'], '', 'cli.usage'],
    [['setup','--unknown'], '', 'cli.usage'],
  ] as [string[], string, string][]) {
    const dir = tempDir()
    const result = run(cli, dir, args, input)
    expect(result.status, result.stderr).toBe(code === 'cli.usage' ? 2 : 1)
    expect(result.stderr).toContain(code)
    expect(readdirSync(dir)).toEqual([])
  }
}, 15000)

test.each(['A','B'])('AC12.7 simultaneous setups, %s wins, no replacement', async winner => {
  const dir = tempDir()
  const cli = buildForTest('test/harness/setup-before-link')
  function launch(name: string) {
    const gate = join(dir, name)
    const child = spawn(process.execPath, [cli, ...setup(name,name)], {
      env: env(dir, { GATE: gate }), timeout: 15000,
    })
    let stderr = ''
    child.stderr.on('data', chunk => { stderr += chunk })
    const closed = new Promise(resolve => child.on('close', status => resolve({ status, stderr })))
    child.stdin.end(password + name)
    return { child, gate, closed }
  }
  const loser = winner === 'A' ? 'B' : 'A'
  const first = launch(winner), second = launch(loser)
  try {
    for (const { child, gate } of [first,second]) {
      while (!existsSync(gate + '.ready')) {
        expect(child.exitCode).toBeNull()
        await delay(20)
      }
    }
    writeFileSync(first.gate, '')
    expect(await first.closed).toMatchObject({ status: 0 })
    writeFileSync(second.gate, '')
    expect(await second.closed).toMatchObject({ status: 1, stderr: expect.stringContaining('setup.db_exists') })
    expect(readdirSync(dir).filter(path => path.endsWith('.tmp'))).toEqual([])
    withReader(file(dir), db => {
      expect(db.prepare('SELECT name, username FROM households JOIN logins ON household_id=households.id').all())
        .toEqual([{ name: winner, username: winner }])
      expect(db.pragma('integrity_check', { simple: true })).toBe('ok')
    })
    expect(await verifyPassword(password + winner, hash(dir))).toBe(true)
    expect(await verifyPassword(password + loser, hash(dir))).toBe(false)
  } finally { first.child.kill(); second.child.kill() }
}, 25000)

test.each(['sync','unlink'])('AC12.8 failure after publication during %s', async ACTION => {
  const dir = tempDir()
  const result = run(buildForTest('test/harness/setup-before-link'), dir, setup(), password, { ACTION })
  if (ACTION === 'sync') {
    expect(result.status).toBe(1)
    expect(result.stderr).toMatch(/setup.durability_uncertain.*Do not run setup again.*\n.*Ne relancez/)
  } else {
    expect(result.status).toBe(0)
    expect(result.stdout).toContain('setup.success')
    expect(result.stderr).toContain('setup.leftover_temp')
    expect(result.stderr).toContain(readdirSync(dir).find(name => name.endsWith('.tmp')))
  }
  const before = checksum(file(dir))
  expect(run(buildForTest('src/cli'), dir, setup()).stderr).toContain('setup.db_exists')
  expect(checksum(file(dir))).toBe(before)
  const db = startup(dir, prod)!
  await client(createApp({ db, staticRoot, secret })).signIn({ username: 'chef', password })
  db.$client.close()
}, 15000)

for (const [command, args] of [['setup', setup()], ['reset', reset]] as const) {
  test.each([password, password + '\n', password + '\r\n', '  spaced pass 12  \n', 'line-one-123\nline-two-123', '\n'])
    (`AC12.9 ${command} preserves spaces and accepts only a single line %j`, async input => {
      const cli = buildForTest('src/cli')
      const dir = tempDir()
      if (command === 'reset') expect(run(cli, dir, setup(), 'another pass').status).toBe(0)
      const before = existsSync(file(dir)) ? checksum(file(dir)) : null
      const result = run(cli, dir, args, input)
      if (input === '\n' || input.startsWith('line')) {
        expect(result.status).toBe(1)
        expect(result.stderr).toContain(input === '\n' ? 'password.empty' : 'password.multiline')
        expect(existsSync(file(dir)) ? checksum(file(dir)) : null).toBe(before)
        return
      }
      expect(result.status, result.stderr).toBe(0)
      const db = startup(dir, prod)!
      const { signIn, request } = client(createApp({ db, staticRoot, secret }))
      const valid = { username: 'chef', password: input.startsWith(' ') ? '  spaced pass 12  ' : password }
      await signIn(valid)
      if (input.startsWith(' ')) {
        expect((await request('/api/auth/login', '', { ...valid, password: valid.password.trim() })).status).toBe(401)
      }
      db.$client.close()
    }, 20000)
}

test('AC16,16a version is storage-independent, production build replaces stale migrations', () => {
  const dir = tempDir()
  const dest = join(root,'dist/migrations')
  mkdirSync(dest, { recursive: true })
  writeFileSync(join(dest,'0099_stale.sql'), 'SELECT 1;')
  const build = spawnSync('pnpm', ['build'], { cwd: root, encoding: 'utf8' })
  expect(build.status, build.stderr).toBe(0)
  expect(readdirSync(dest)).toEqual(prod.map(m => m.name))
  for (const m of prod) expect(readFileSync(join(dest,m.name),'utf8')).toBe(m.sql)
  for (const DATA_DIR of [undefined, '/sys', dir]) {
    const result = run(join(root,'dist/cli.js'), dir, ['--version'], '', { DATA_DIR, PORT: 'bad', SESSION_SECRET: undefined })
    expect(result.status).toBe(0)
    expect(result.stdout).toBe('crema-fox 0.1.0 schema ' + prod.length + '\n')
    expect(result.stderr).toBe('')
  }
  expect(readdirSync(dir)).toEqual([])
}, 30000)

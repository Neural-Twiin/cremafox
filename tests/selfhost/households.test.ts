import { execFileSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { copyFileSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, describe, expect, test } from 'vitest'
import { loginStatus, signIn } from './support/api'
import { householdEnv, project, projectVolumes, verifyProject } from './support/project'

const image = process.env.X13_PR_IMAGE
if (!image) throw new Error('Set X13_PR_IMAGE (AGENTS.md §4)')
type Household = Awaited<ReturnType<typeof project>>

// These folders may resolve to someone else's project. Never run Compose teardown here.
function withFolder(check: (cwd: string) => void) {
  const cwd = mkdtempSync(join(tmpdir(), 'crema-check-'))
  try {
    copyFileSync('compose.yaml', join(cwd, 'compose.yaml'))
    check(cwd)
  } finally { rmSync(cwd, { recursive: true }) }
}

async function healthy({ compose, baseURL }: Household) {
  await expect.poll(() => compose('ps', 'crema'), { timeout: 90_000, interval: 1000 }).toContain('(healthy)')
  const health = await fetch(baseURL + '/healthz')
  expect(health.status).toBe(200)
  expect(await health.json()).toEqual({ status: 'ok' })
}

async function install(p: Household) {
  expect(p.compose('config').split('\n')[0]).toBe('name: ' + p.name)
  const listing = p.compose('run', '--rm', 'crema', 'ls', '-A', '/data')
  console.log(p.name, { listing })
  expect(listing).toBe('')
  expect(projectVolumes(p.name)).toBe(p.name + '_crema-data')
  const output = p.runSetup(p.name)
  expect(output).toContain('[setup.success]')
  expect(output).not.toContain('setup.db_exists')
  p.compose('up', '-d')
  await healthy(p)
}

describe('Households on the same Docker host', { concurrent: false }, () => {
  let a: Household, b: Household
  let personId: string, bagId: string, s1: string, container: string

  afterAll(() => {
    try { b?.close() }
    finally { a?.close() }
  })

  test('H0 two plain checkouts still resolve to the original project and volume', () => {
    for (let i = 0; i < 2; i++) withFolder(cwd => {
      const secret = randomBytes(32).toString('hex')
      writeFileSync(join(cwd, '.env'), `CREMA_IMAGE=${image}\nSESSION_SECRET=${secret}\n`, { mode: 0o600 })
      verifyProject(cwd, householdEnv(), { name: 'crema-fox', port: '3000', image })
    })
  })

  test('H1 A starts empty and saves a favourite', async () => {
    a = await project(image, 'household')
    await install(a)
    const session = await signIn(a)
    personId = session.personId
    const gear = await session.equipment()
    bagId = gear.bagId
    s1 = await session.record(gear, 'S1')
    await session.promote(s1)
    container = a.compose('ps', '-q', 'crema')
    expect(container).toBeTruthy()
    console.log(a.name, container)
  })

  test('H2 B starts with its own empty volume while A holds data', async () => {
    expect(container, 'H1 must finish before B starts').toBeTruthy()
    b = await project(image, 'household')
    expect(b.name).not.toBe(a.name)
    await install(b)
  })

  test('H3 B sees no records from A and each server rejects the other login', async () => {
    expect(b, 'H2 must create B').toBeDefined()
    const session = await signIn(b)
    expect(session.personId).not.toBe(personId)
    expect((await session.get('people')).map((p: { id: string }) => p.id)).toEqual([session.personId])
    for (const path of ['grinders', 'coffees', 'bags', 'favourites']) {
      expect(await session.get(path), path).toEqual([])
    }
    await session.get('bags/' + bagId, 404)
    expect(await loginStatus({ ...a, baseURL: b.baseURL })).toBe(401)
    expect(await loginStatus({ ...b, baseURL: a.baseURL })).toBe(401)
  })

  test('H5 the guard rejects a colliding checkout that would open A’s database', () => {
    expect(container, 'H1 must start A').toBeTruthy()
    withFolder(cwd => {
      const name = 'crema-' + randomBytes(10).toString('hex')
      const env = householdEnv()
      const yaml = readFileSync('compose.yaml', 'utf8').replace(/^name: crema-fox$/m, 'name: ' + a.name)
      writeFileSync(join(cwd, 'compose.yaml'), yaml)
      const settings = readFileSync(join(a.cwd, '.env'), 'utf8').replace(/^COMPOSE_PROJECT_NAME=.*\n/m, '')
      writeFileSync(join(cwd, '.env'), settings, { mode: 0o600 })
      expect(() => verifyProject(cwd, env, { name, port: a.port, image, fresh: true }))
        .toThrow(`name: expected ${name}, got ${a.name}`)
      expect(existsSync(cwd)).toBe(true)
      expect(projectVolumes(name)).toBe('')

      // Only list files after confirming that the collision is with our own A.
      verifyProject(cwd, env, { name: a.name, port: a.port, image })
      const listing = execFileSync('docker', ['compose', 'run', '--rm', 'crema', 'ls', '-A', '/data'],
        { cwd, env, encoding: 'utf8', timeout: 150_000, stdio: 'pipe' })
      console.log(a.name, { listing })
      expect(listing.split('\n')).toContain('crema.sqlite')
    })
    expect(b, 'H2 must create B').toBeDefined()
    withFolder(cwd => {
      copyFileSync(join(b.cwd, '.env'), join(cwd, '.env'))
      verifyProject(cwd, { ...householdEnv(), COMPOSE_PROJECT_NAME: a.name }, { name: a.name, port: b.port, image })
    })
  })

  test('H4 A still has its original healthy container, shot and favourite', async () => {
    expect(container, 'H1 must start A').toBeTruthy()
    const current = a.compose('ps', '-q', 'crema')
    console.log(a.name, current)
    expect(current).toBe(container)
    await healthy(a)
    const session = await signIn(a, personId)
    await session.verify(bagId, s1)
  })
})

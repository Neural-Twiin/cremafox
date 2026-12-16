import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

async function freePort() {
  const server = createServer()
  await new Promise<void>((ready, reject) => server.once('error', reject).listen(0, '0.0.0.0', ready))
  const address = server.address()
  server.close()
  assert(address && typeof address !== 'string')
  return String(address.port)
}

export function docker(...args: string[]) {
  return execFileSync('docker', args, { encoding: 'utf8', timeout: 120_000 }).trim()
}

export function projectVolumes(name: string) {
  return docker('volume', 'ls', '-q', '--filter', 'label=com.docker.compose.project=' + name)
}

export function householdEnv() {
  const env: NodeJS.ProcessEnv = {
    ...process.env, COMPOSE_FILE: 'compose.yaml:' + resolve('tests/selfhost/compose.x13.yaml'),
  }
  // Exercise the guide's .env, even when the caller has exported overrides.
  for (const key of ['COMPOSE_PROJECT_NAME', 'CREMA_PORT', 'CREMA_IMAGE', 'SESSION_SECRET']) delete env[key]
  return env
}

export function verifyProject(cwd: string, env: NodeJS.ProcessEnv, expected: {
  name: string, port: string, image: string, fresh?: boolean
}) {
  const config = JSON.parse(execFileSync('docker', ['compose', 'config', '--format', 'json'], {
    cwd, env, encoding: 'utf8', timeout: 120_000,
  }))
  // Compare fields individually. The full configuration contains SESSION_SECRET.
  function check(field: string, actual: unknown, wanted: string) {
    if (actual !== wanted) throw new Error(`${field}: expected ${wanted}, got ${actual}`)
  }
  check('name', config.name, expected.name)
  check('volume', config.volumes?.['crema-data']?.name, expected.name + '_crema-data')
  check('port', config.services?.crema?.ports?.[0]?.published, expected.port)
  check('image', config.services?.crema?.image, expected.image)
  if (expected.fresh) {
    const volumes = projectVolumes(expected.name)
    if (volumes) throw new Error(`volumes: expected none for ${expected.name}, got ${volumes}`)
  }
}

export async function project(image: string, override: 'no-egress' | 'x13' | 'household') {
  assert(image, 'Set the image tag')
  const port = await freePort()
  const name = 'crema-' + randomBytes(10).toString('hex')
  const cwd = mkdtempSync(join(tmpdir(), name))
  const household = override === 'household'
  const username = household ? name : 'barista'
  const password = randomBytes(20).toString('hex')
  const secret = randomBytes(32).toString('hex')
  const env: NodeJS.ProcessEnv = household ? householdEnv() : {
    ...process.env, CREMA_PORT: port, COMPOSE_PROJECT_NAME: name,
    COMPOSE_FILE: 'compose.yaml:' + resolve('tests/selfhost/compose.' + override + '.yaml'),
  }
  // Exported values would override the operator's .env during image changes.
  delete env.CREMA_IMAGE
  delete env.SESSION_SECRET
  function compose(...args: string[]) {
    return execFileSync('docker', ['compose', ...args], {
      cwd, env, encoding: 'utf8', timeout: 150_000, stdio: 'pipe',
      input: args.includes('--password-stdin') ? password + '\n' : undefined,
    }).trim()
  }
  function selectImage(tag: string, fresh = false) {
    const settings = household ? `COMPOSE_PROJECT_NAME=${name}\nCREMA_PORT=${port}\n` : ''
    writeFileSync(join(cwd, '.env'), `CREMA_IMAGE=${tag}\nSESSION_SECRET=${secret}\n${settings}`, { mode: 0o600 })
    if (household) return verifyProject(cwd, env, { name, port, image: tag, fresh })
    for (const image of compose('config', '--images').split('\n')) assert.equal(image, tag)
  }
  function setup() {
    assert.equal(compose('ps', '-a', '-q', 'crema'), '')
    assert.equal(projectVolumes(name), '')
    runSetup('Maison')
  }
  function runSetup(householdName: string) {
    return compose('run', '--rm', '-T', 'crema', 'crema', 'setup',
      '--household', householdName, '--username', username, '--password-stdin')
  }
  function close() {
    const pin = household ? ['-p', name] : []
    try {
      mkdirSync('test-results/selfhost', { recursive: true })
      writeFileSync('test-results/selfhost/' + name + '.log', compose(...pin, 'logs', '--no-color'))
    } finally {
      try { compose(...pin, 'down', '-v', '--remove-orphans') }
      finally { rmSync(cwd, { recursive: true }) }
    }
  }
  try {
    copyFileSync('compose.yaml', join(cwd, 'compose.yaml'))
    selectImage(image, true)
    return {
      name, cwd, port, baseURL: 'http://127.0.0.1:' + port, username, password,
      compose, setup, runSetup, selectImage, close,
    }
  } catch (error) {
    rmSync(cwd, { recursive: true })
    throw error
  }
}

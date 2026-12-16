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

export async function project(image: string, override: 'no-egress' | 'x13') {
  assert(image, 'Set the image tag')
  const port = await freePort()
  const name = 'crema-' + randomBytes(10).toString('hex')
  const cwd = mkdtempSync(join(tmpdir(), name))
  const username = 'barista'
  const password = randomBytes(20).toString('hex')
  const secret = randomBytes(32).toString('hex')
  const env: NodeJS.ProcessEnv = {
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
  function selectImage(tag: string) {
    writeFileSync(join(cwd, '.env'), `CREMA_IMAGE=${tag}\nSESSION_SECRET=${secret}\n`, { mode: 0o600 })
    for (const image of compose('config', '--images').split('\n')) assert.equal(image, tag)
  }
  function setup() {
    assert.equal(compose('ps', '-a', '-q', 'crema'), '')
    assert.equal(docker('volume', 'ls', '-q', '--filter', 'label=com.docker.compose.project=' + name), '')
    compose('run', '--rm', '-T', 'crema', 'crema', 'setup',
      '--household', 'Maison', '--username', username, '--password-stdin')
  }
  function close() {
    try {
      mkdirSync('test-results/selfhost', { recursive: true })
      writeFileSync('test-results/selfhost/' + name + '.log', compose('logs', '--no-color'))
    } finally {
      try { compose('down', '-v', '--remove-orphans') }
      finally { rmSync(cwd, { recursive: true }) }
    }
  }
  try {
    copyFileSync('compose.yaml', join(cwd, 'compose.yaml'))
    selectImage(image)
    return { name, baseURL: 'http://127.0.0.1:' + port, username, password, compose, setup, selectImage, close }
  } catch (error) {
    rmSync(cwd, { recursive: true })
    throw error
  }
}

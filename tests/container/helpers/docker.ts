import { execFileSync, spawnSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { onTestFinished } from 'vitest'
import { setTimeout as delay } from 'node:timers/promises'

export function docker(...args: string[]) {
  return execFileSync('docker', args, { encoding: 'utf8' }).trim()
}

export async function waitForHealth(url: string) {
  const deadline = Date.now() + 15000
  while (true) {
    try {
      return await fetch(url + '/healthz', { signal: AbortSignal.timeout(1000) })
    } catch (error) {
      if (Date.now() >= deadline) throw error
      await delay(100)
    }
  }
}

const image = process.env.CREMA_IMAGE
if (!image) throw new Error('Set CREMA_IMAGE to the built image tag')
export const tag = image
export const auth = { username: 'chef', password: 'container-test-only' }
export const secret = ['-e','SESSION_SECRET=' + 'test'.repeat(10)]

export function runContainer(args: string[], { stdin, timeoutMs = 15000 }: { stdin?: string, timeoutMs?: number } = {}) {
  const name = 'crema-' + randomUUID()
  const result = spawnSync('docker', ['run','--name',name,...args], {
    input: stdin, encoding: 'utf8', timeout: timeoutMs, killSignal: 'SIGKILL',
  })
  const timedOut = (result.error as NodeJS.ErrnoException | undefined)?.code === 'ETIMEDOUT'
  if (timedOut) spawnSync('docker', ['rm','-f',name])
  else if (result.error) throw result.error
  const { status, signal, stdout, stderr } = result
  return { status, signal, stdout, stderr, timedOut }
}

export function success(result: ReturnType<typeof runContainer>) {
  if (result.timedOut) throw new Error('timed out')
  if (result.status !== 0) throw new Error(result.stderr)
  return result.stdout.trim()
}
export function volume() {
  const name = docker('volume','create')
  onTestFinished(() => { docker('volume','rm',name) })
  return name
}
export function setup(name: string) {
  return runContainer(['--rm','-i','-v', name + ':/data', tag, 'crema','setup',
    '--household','Maison','--username',auth.username,'--password-stdin'], { stdin: auth.password + '\n' })
}
export function startServer(name: string, port = 3000) {
  const env = port === 3000 ? [] : ['-e', `PORT=${port}`]
  return success(runContainer(['-d','-p',`127.0.0.1::${port}`, ...env, ...secret, '-v', name + ':/data', tag]))
}
export async function serving(name: string, check: (url: string, health: Response) => Promise<void>) {
  const id = startServer(name)
  try {
    const url = 'http://' + docker('port', id, '3000/tcp')
    await check(url, await waitForHealth(url))
  } finally { docker('rm','-f',id) }
}

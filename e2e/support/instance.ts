import { randomBytes } from 'node:crypto'
import { mkdirSync, readdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { docker, runContainer, success, tag, waitForHealth } from '../../tests/container/helpers/docker'
import { waitForHostLinkLocal, type LinkResult } from './host-link'

export const mountPath = '/data'

type LifecycleEvent = {
  t: number
  worker: number
  containerShortId: string | null
  event: 'run-requested' | 'healthy' | 'link-settled' | 'stop-requested' | 'removed'
} & Partial<LinkResult>

export function workerLifecycle(outputDir: string, worker: number) {
  const dir = join(outputDir, 'container-lifecycle')
  mkdirSync(dir, { recursive: true })
  const file = join(dir, worker + '.json')
  const events: LifecycleEvent[] = []
  return {
    record(event: LifecycleEvent['event'], container = '', details?: LinkResult) {
      const entry = { t: Date.now(), worker, containerShortId: container.slice(0, 12) || null, event, ...details }
      events.push(entry)
      // Publish a complete list even if another worker fails during this write.
      writeFileSync(file + '.tmp', JSON.stringify(events))
      renameSync(file + '.tmp', file)
      return entry
    },
    snapshot(start: number) {
      // Align every worker with the failing test's request clock.
      return readdirSync(dir).filter(name => name.endsWith('.json'))
        .flatMap(name => JSON.parse(readFileSync(join(dir, name), 'utf8')) as LifecycleEvent[])
        .map(entry => ({ ...entry, t: entry.t - start }))
        .sort((a, b) => a.t - b.t)
    },
  }
}

let loggedLink = false

export async function startInstance({ setUp, lifecycle, waitForLink = waitForHostLinkLocal }: {
  setUp: boolean, lifecycle: ReturnType<typeof workerLifecycle>
  waitForLink?: typeof waitForHostLinkLocal
}) {
  const username = 'barista'
  const householdName = 'Maison'
  const password = randomBytes(20).toString('hex')
  const volume = docker('volume', 'create')
  const mount = volume + ':' + mountPath
  let container = ''
  function stop() {
    try {
      if (container) {
        try {
          lifecycle.record('stop-requested', container)
        } finally {
          docker('rm', '-f', container)
        }
        lifecycle.record('removed', container)
      }
    } finally {
      docker('volume', 'rm', volume)
    }
  }
  try {
    const requested = lifecycle.record('run-requested')
    if (setUp) {
      success(runContainer(['--rm', '-i', '-v', mount, tag, 'crema', 'setup',
        '--household', householdName, '--username', username, '--password-stdin'],
      { stdin: password + '\n' }))
    }
    container = success(runContainer(['-d', '-p', '127.0.0.1::3000', '-v', mount,
      '-e', 'SESSION_SECRET=' + randomBytes(32).toString('hex'), tag]))
    requested.containerShortId = container.slice(0, 12)
    const baseURL = 'http://' + docker('port', container, '3000/tcp')
    const ip = docker('inspect', '-f', '{{.NetworkSettings.Networks.bridge.IPAddress}}', container)
    const lanURL = 'http://' + ip + ':3000'
    const response = await waitForHealth(baseURL)
    if (!response.ok) throw new Error('Health check failed: ' + response.status)
    lifecycle.record('healthy', container)
    const result = await waitForLink(container)
    lifecycle.record('link-settled', container, result)
    if (process.env.CI && !loggedLink) {
      console.log(result.reason ? `link-settled skipped: ${result.reason}` :
        `link-settled ${result.link} waited=${result.waitedMs}ms`)
      loggedLink = true
    }
    return { baseURL, lanURL, container, volume, username, password, householdName, stop }
  } catch (error) {
    stop()
    throw error
  }
}

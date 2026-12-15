import { randomBytes } from 'node:crypto'
import { docker, runContainer, success, tag, waitForHealth } from '../../tests/container/helpers/docker'

export const mountPath = '/data'

export async function startInstance({ setUp }: { setUp: boolean }) {
  const username = 'barista'
  const householdName = 'Maison'
  const password = randomBytes(20).toString('hex')
  const volume = docker('volume', 'create')
  const mount = volume + ':' + mountPath
  let container = ''
  function stop() {
    try {
      if (container) docker('rm', '-f', container)
    } finally {
      docker('volume', 'rm', volume)
    }
  }
  try {
    if (setUp) {
      success(runContainer(['--rm', '-i', '-v', mount, tag, 'crema', 'setup',
        '--household', householdName, '--username', username, '--password-stdin'],
      { stdin: password + '\n' }))
    }
    container = success(runContainer(['-d', '-p', '127.0.0.1::3000', '-v', mount,
      '-e', 'SESSION_SECRET=' + randomBytes(32).toString('hex'), tag]))
    const baseURL = 'http://' + docker('port', container, '3000/tcp')
    const ip = docker('inspect', '-f', '{{.NetworkSettings.Networks.bridge.IPAddress}}', container)
    const lanURL = 'http://' + ip + ':3000'
    const response = await waitForHealth(baseURL)
    if (!response.ok) throw new Error('Health check failed: ' + response.status)
    return { baseURL, lanURL, container, volume, username, password, householdName, stop }
  } catch (error) {
    stop()
    throw error
  }
}

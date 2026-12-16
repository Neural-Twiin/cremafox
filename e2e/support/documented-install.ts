import { expect, test as base } from '@playwright/test'
import { docker, project } from '../../tests/selfhost/support/project'

type Install = Awaited<ReturnType<typeof project>>

function verifyIsolation({ compose, name }: Install) {
  const id = compose('ps', '-q', 'crema')
  const network = name + '_isolated'
  expect(docker('inspect', '-f', '{{range $key, $value := .NetworkSettings.Networks}}{{$key}} {{end}}', id)).toBe(network)
  expect(docker('network', 'inspect', '-f', '{{.Internal}}', network)).toBe('true')
  const probe = (service: string, script: string) => compose('exec', '-T', service, 'node', '-e', script)
  const keys = probe('crema', 'console.log(Object.keys(process.env).join("\\n"))')
  expect(keys.split('\n').filter(key => /^VISION_|_KEY$|_TOKEN$/.test(key))).toEqual([])

  const request = `fetch('http://1.1.1.1/', { signal: AbortSignal.timeout(15000) })
    .then(r => console.log(r.status), e => console.log(e.cause?.code ?? e.name))`
  const blocked = probe('crema', request)
  const dns = probe('crema', "require('node:dns').lookup('example.com', (err, ip) => console.log(err?.code ?? ip))")
  const control = probe('gateway', request)
  console.log(name, { blocked, dns, control })
  expect(blocked).toMatch(/^(ENETUNREACH|EHOSTUNREACH|ETIMEDOUT|TimeoutError|UND_ERR_CONNECT_TIMEOUT)$/)
  expect(dns).toMatch(/^(EAI_AGAIN|ENOTFOUND)$/)
  expect(control).toMatch(/^2\d\d$/)
}

export const test = base.extend<object, { documentedInstall: Install }>({
  documentedInstall: [async ({}, use) => {
    const instance = await project(process.env.CREMA_IMAGE!, 'no-egress')
    try {
      instance.setup()
      instance.compose('up', '-d', '--wait', '--wait-timeout', '120')
      verifyIsolation(instance)
      const health = await fetch(instance.baseURL + '/healthz')
      expect(health.status).toBe(200)
      expect(await health.json()).toEqual({ status: 'ok' })
      await use(instance)
    } finally { instance.close() }
  }, { scope: 'worker', auto: true, timeout: 1_200_000 }],
  baseURL: async ({ documentedInstall }, use) => use(documentedInstall.baseURL),
})

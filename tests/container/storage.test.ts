import { randomUUID } from 'node:crypto'
import { expect, test } from 'vitest'
import { auth, runContainer, secret, serving, setup, success, tag, volume } from './helpers/docker'

test.each(['data_dir_unset', 'not_mounted', 'read_only', 'not_writable'])('AC10 X7 refuses storage.%s', code => {
  const args = code === 'data_dir_unset' ? ['-e','DATA_DIR=']
    : code === 'read_only' ? ['-v', volume() + ':/data:ro']
    : code === 'not_writable' ? ['--mount','type=tmpfs,destination=/data,tmpfs-mode=0755'] : []
  const result = runContainer(['--rm', ...secret, ...args, tag], { timeoutMs: 15000 })
  expect(result.timedOut, 'timed out').toBe(false)
  expect(result.status, result.stderr).toBe(1)
  expect(result.stderr).toContain('storage.' + code)
})

async function login(url: string) {
  const response = await fetch(url + '/api/auth/login', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(auth),
  })
  expect(response.status).toBe(200)
  return response.headers.get('set-cookie')!.split(';')[0]!
}

test('AC10 X7 person survives forced removal and container replacement', async () => {
  const name = volume()
  success(setup(name))
  const draft = { displayName: 'Lou', language: 'fr' }
  let person: unknown
  await serving(name, async url => {
    const response = await fetch(url + '/api/people', {
      method: 'POST', body: JSON.stringify(draft),
      headers: { cookie: await login(url), 'Content-Type': 'application/json', 'Idempotency-Key': randomUUID() },
    })
    expect(response.status).toBe(201)
    person = await response.json()
    expect(person).toEqual({ ...draft, id: expect.any(String) })
  })
  await serving(name, async url => {
    const response = await fetch(url + '/api/people', { headers: { cookie: await login(url) } })
    expect(await response.json()).toEqual([person])
  })
}, 60000)

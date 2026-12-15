import { readdirSync } from 'node:fs'
import { expect, test } from 'vitest'
import { auth, runContainer, serving, setup, success, tag, volume } from './helpers/docker'

test('AC11 empty volume stays empty before setup', async () => {
  const name = volume()
  await serving(name, async (url, health) => {
    expect(health.status).toBe(200)
    expect(await health.json()).toEqual({ status: 'setup_required' })
    const login = await fetch(url + '/api/auth/login', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(auth),
    })
    expect(login.status).toBe(503)
    expect(await login.json()).toMatchObject({ error: { code: 'not_set_up' } })
    expect((await fetch(url + '/api/people')).status).toBe(401)
  })
  expect(success(runContainer(['--rm','-v', name + ':/data', tag, 'ls','-A','/data']))).toBe('')
})

test('AC16 AC26 image version, data owner and setup refusal with unchanged checksum', () => {
  expect(success(runContainer(['--rm',tag,'crema','--version']))).toBe('crema-fox 0.1.0 schema ' + readdirSync('apps/server/migrations').length)
  expect(success(runContainer(['--rm',tag,'stat','-c','%U','/data']))).toBe('node')
  const name = volume()
  const hash = () => success(runContainer(['--rm','-v',name + ':/data',tag,'sha256sum','/data/crema.sqlite']))
  expect(success(setup(name))).toContain('setup.success')
  const before = hash()
  const repeat = setup(name)
  expect(repeat.timedOut, 'timed out').toBe(false)
  expect(repeat.status).toBe(1)
  expect(repeat.stderr).toContain('setup.db_exists')
  expect(hash()).toBe(before)
}, 60000)

import { readdirSync } from 'node:fs'
import { expect, test } from 'vitest'
import { createApp } from '../src/app'
import { startup } from '../src/persistence/startup'
import { api, client, credentials, failure, secret, staticRoot } from './fixtures/api'
import { prod, tempDir } from './fixtures/db'

test('AC11 empty volume stays empty, public health reports setup_required', async () => {
  const dir = tempDir()
  const app = createApp({ db: startup(dir, prod), secret, staticRoot })
  const { request } = client(app)
  const response = await app.request('/healthz')
  expect(response.status).toBe(200)
  expect(await response.json()).toEqual({ status: 'setup_required' })
  await failure(await request('/api/auth/login', '', credentials), 503, 'not_set_up')
  await failure(await request('/api/people'), 401, 'unauthenticated')
  expect(readdirSync(dir)).toEqual([])
})
test('reports health without a session', async () => {
  const { app, db } = await api({ log() {} })
  const response = await app.request('/healthz')
  expect(response.status).toBe(200)
  expect(await response.json()).toEqual({ status: 'ok' })
  db.$client.close()
  expect((await app.request('/healthz')).status).toBe(503)
})

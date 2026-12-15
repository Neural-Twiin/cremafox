import { expect, test } from 'vitest'
import { app } from '../src/app'

test('reports health without a session', async () => {
  const response = await app.request('/healthz')
  expect(response.status).toBe(200)
  expect(await response.json()).toEqual({ status: 'ok' })
})

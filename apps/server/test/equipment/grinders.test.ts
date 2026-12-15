import { expect, test } from 'vitest'
import { validateGrinder } from '@crema/domain'
import { failure } from '../fixtures/api'
import { createdAt } from '../fixtures/entities'
import { fixture, mill, snapshot, v1 } from './fixture'

test('AC1 grinder defaults, direction, bounds, null and omission', async () => {
  const { db, ok, send } = await fixture()
  const before = snapshot(db)
  for (const data of [{ name: 'Mill' }, { ...mill, maxSetting: -1 },
    { ...mill, minSetting: -2, maxSetting: -1 }, { ...mill, minSetting: 10, maxSetting: 10 }]) {
    const validation = validateGrinder({ ...data, stepSize: 1 })
    expect(validation.ok).toBe(false)
    if (!validation.ok) await failure(await send('grinders', data), 422, 'validation_failed', { issues: validation.issues })
  }
  await failure(await send('grinders', { ...mill, stepSize: null }), 422, 'validation_failed',
    { issues: [{ field: 'stepSize', code: 'invalid_type' }] })
  expect(snapshot(db)).toEqual(before)
  expect((await ok('grinders', mill)).stepSize).toBe(1)
  const data = { ...mill, minSetting: 0, maxSetting: 40, stepSize: 0.5 }
  const grinder = await ok('grinders', data)
  expect(grinder).toEqual({ ...data, id: expect.any(String), createdAt, updatedAt: createdAt, archivedAt: null,
    version: 1, hasShots: false })
  const path = 'grinders/' + grinder.id
  for (const changes of [{ minSetting: -2 }, { name: null }, { finerIs: null }]) {
    expect((await send(path, { ...v1, ...changes }, 'PATCH')).status).toBe(422)
    expect(await ok(path)).toEqual(grinder)
  }
  expect(await ok(path, { ...v1, name: 'Test' }, 'PATCH')).toMatchObject({ minSetting: 0, maxSetting: 40 })
  expect(await ok(path, { expectedVersion: 2, minSetting: null }, 'PATCH')).toMatchObject({ minSetting: null, maxSetting: 40 })
  expect(await ok(path, { expectedVersion: 3, maxSetting: null }, 'PATCH')).toMatchObject({ minSetting: null, maxSetting: null })
})

import { expect, test } from 'vitest'
import { failure } from '../fixtures/api'
import { fixture, mill, names, v1 } from './fixture'

test('AC9 shape precedes version, version precedes domain validation', async () => {
  const { send, ok } = await fixture()
  expect((await send('bags?active=yes')).status).toBe(422)
  await failure(await send('bags/bad'), 404, 'not_found')
  const path = 'grinders/' + (await ok('grinders', mill)).id
  await ok(path + '/archive', v1, 'POST')
  for (const data of [v1, mill, { ...mill, expectedVersion: 0 }, { ...v1, archivedAt: null },
    { ...v1, id: 'other' }, { ...v1, stepSize: '1' }, { ...v1, foo: true }]) {
    expect((await send(path, data, 'PATCH')).status).toBe(422)
  }
  await failure(await send(path, { ...v1, minSetting: -2 }, 'PATCH'), 409, 'stale_version', { currentVersion: 2 })
  await failure(await send('bags', { coffeeId: 'missing' }), 422, 'validation_failed',
    { issues: [{ field: 'expectedCoffee', code: 'required' }] })
  await failure(await send('bags/bad', { ...v1, expectedCoffee: names }, 'PATCH'), 422, 'validation_failed',
    { issues: [{ field: 'expectedCoffee', code: 'unknown_field' }] })
  for (const data of [{}, { newCoffee: { ...names, version: 1 } }, { newCoffee: names, coffeeId: 'both' }]) {
    expect((await send('bags', data)).status).toBe(422)
  }
})

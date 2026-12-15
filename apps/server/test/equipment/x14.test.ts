import { expect, test } from 'vitest'
import { failure } from '../fixtures/api'
import { fixture, mill, names, v1 } from './fixture'

test('AC6 X14 first edit wins, second reloads and explicitly retries', async () => {
  const { ok, request, signIn } = await fixture()
  const other = await signIn()
  const bag = await ok('bags', { newCoffee: names })
  const grinder = await ok('grinders', mill)
  for (const [path, field, first, next] of [
    ['coffees/' + bag.coffeeId, 'origin', 'Ethiopia', 'Kenya'],
    ['grinders/' + grinder.id, 'name', 'First', 'Second'],
    ['bags/' + bag.id, 'openedDate', '2026-01-01', '2026-01-02'],
  ] as const) {
    expect(await ok(path, { ...v1, [field]: first }, 'PATCH')).toMatchObject({ version: 2 })
    const retry = (expectedVersion: number) => request('/api/' + path, other, { expectedVersion, [field]: next }, {}, 'PATCH')
    await failure(await retry(1), 409, 'stale_version', { currentVersion: 2 })
    expect(await ok(path)).toMatchObject({ version: 2, [field]: first })
    expect(await (await retry(2)).json()).toMatchObject({ version: 3, [field]: next })
  }
})

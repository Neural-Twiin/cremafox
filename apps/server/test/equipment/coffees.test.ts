import { expect, test } from 'vitest'
import { failure } from '../fixtures/api'
import { fixture, names, snapshot, v1 } from './fixture'

test('AC7 create and edit reject normalised duplicates even when archived, excluding self', async () => {
  const { db, ok, send } = await fixture()
  const { coffeeId } = await ok('bags', { newCoffee: names })
  const duplicate = { roaster: '  pilot   COFFEE ', name: 'guji hambela' }
  const second = await ok('bags', { newCoffee: { roaster: 'Café Saint-Henri', name: 'Décaféiné' } })
  await failure(await send('bags', { newCoffee: { roaster: 'cafe saint-henri', name: 'DECAFEINE' } }),
    409, 'coffee_exists', { coffeeId: second.coffeeId, archived: false })
  await ok('coffees/' + coffeeId, { ...v1, name: duplicate.name }, 'PATCH')
  for (const archived of [false, true]) {
    if (archived) await ok('coffees/' + coffeeId + '/archive', { expectedVersion: 2 }, 'POST')
    const before = snapshot(db)
    await failure(await send('bags', { newCoffee: duplicate }), 409, 'coffee_exists', { coffeeId, archived })
    await failure(await send('coffees/' + second.coffeeId, { ...duplicate, ...v1 }, 'PATCH'), 409,
      'coffee_exists', { coffeeId, archived })
    expect(snapshot(db)).toEqual(before)
  }
})

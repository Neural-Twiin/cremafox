import { expect, expectTypeOf, test } from 'vitest'
import { applySuggestion, recheckPrefill, suggestNext, type Favourite, type Shot } from '../../src/index'
import { deepFreeze } from '../arbitraries'
import { archived, base } from './fixture'

test.each([['active', {}], ['archived', archived], ['out of range', { maxSetting: 10 }]] as const)(
  'favourite stays intact with %s grinder', (_, change) => {
    expectTypeOf(suggestNext).parameter(0).not.toHaveProperty('favourite')
    const createdAt = '2026-01-01T12:00:00Z'
    const shot: Shot = deepFreeze({ ...base.shot, grinderId: 'g', id: 's', bagId: 'b', personId: 'p', note: null, createdAt })
    const favourite: Favourite = deepFreeze({
      id: 'f', personId: 'p', coffeeId: 'c', shotId: shot.id, createdAt, activeFrom: createdAt, replacedAt: null,
    })
    const before = structuredClone({ shot, favourite })
    const grinder = { ...base.grinder, id: 'g', name: 'Mill', ...change }
    const input = deepFreeze({ ...base, shot, grinder, rating: { ...base.rating, taste: -1 } })
    const decision = suggestNext(input)!
    const next = deepFreeze(applySuggestion(shot, decision))
    const prefill = recheckPrefill(next, grinder)
    expect({ shot, favourite }).toStrictEqual(before)
    expect(decision).not.toBe(input)
    expect(next).not.toBe(shot)
    expect(prefill.recipe).not.toBe(next)
    expect(prefill.recipe).not.toHaveProperty('timeS')
  })

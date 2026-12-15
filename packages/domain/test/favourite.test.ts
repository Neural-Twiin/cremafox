import { expect, expectTypeOf, test } from 'vitest'
import { DomainInvariantError, planPromotion } from '../src/index'

const now = '2026-12-14T12:00:00Z'
const input = {
  personId: 'p', shot: { id: 's', personId: 'p', bagId: 'b' }, bag: { id: 'b', coffeeId: 'a' },
  isRated: true, activeFavourite: null, now,
}
const activeFavourite = { id: 'f', shotId: 'old', personId: 'p', coffeeId: 'a' }
const create = { personId: 'p', coffeeId: 'a', shotId: 's', activeFrom: now }

test.each([
  [{ personId: 'other' }, 'shot_not_owned'],
  [{ isRated: false }, 'shot_not_rated'],
  [{ bag: { id: 'other', coffeeId: 'a' } }, 'bag_mismatch'],
] as const)('rejects %j with %s', (change, code) => {
  expect(planPromotion({ ...input, ...change })).toStrictEqual({ ok: false, code })
})

test('creates only for the verified bag’s coffee', () => {
  expectTypeOf(planPromotion).parameter(0).not.toHaveProperty('coffeeId')
  expect(planPromotion(input)).toStrictEqual({ ok: true, close: null, create })
})
test('closes the previous favourite at the new active time', () => {
  expect(planPromotion({ ...input, activeFavourite })).toStrictEqual({
    ok: true, close: { id: 'f', replacedAt: now }, create,
  })
})
test('already active shot is a no-op', () => {
  expect(planPromotion({ ...input, activeFavourite: { ...activeFavourite, shotId: 's' } }))
    .toStrictEqual({ ok: true, close: null, create: null })
})
test.each(['personId', 'coffeeId'])('throws before any write for wrong favourite %s', field => {
  const other = Object.freeze({ ...activeFavourite, [field]: 'other' })
  expect(() => planPromotion({ ...input, activeFavourite: other })).toThrow(DomainInvariantError)
  expect(other).toEqual({ ...activeFavourite, [field]: 'other' })
})

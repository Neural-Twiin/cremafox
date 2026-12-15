import { expect, expectTypeOf, test } from 'vitest'
import { applySuggestion, DomainInvariantError, suggestNext, type SuggestionDecision, type SuggestInput } from '../../src/index'
import { adjust, archived, base, keep } from './fixture'

const { shot, grinder, rating } = base
const narrowed = { ...grinder, maxSetting: 10 }
const cases: [string, Partial<SuggestInput>, SuggestionDecision | null][] = [
  ['0 unrated', { rating: null, bag: archived }, null],
  ['E(a) grinder archived', { grinder: { ...grinder, ...archived }, bag: archived }, keep('grinder_archived')],
  ['E(b) bag archived', { bag: archived }, keep('bag_archived')],
  ['E(b) coffee archived', { coffee: archived }, keep('bag_archived')],
  ['E(c) below min', { grinder: { ...grinder, minSetting: 13 } }, keep('grinder_out_of_range')],
  ['E(c) above max', { grinder: narrowed }, keep('grinder_out_of_range')],
  ['E grinder archive before bounds', { grinder: { ...narrowed, ...archived } }, keep('grinder_archived')],
  ['E bag archive before bounds', { grinder: narrowed, bag: archived }, keep('bag_archived')],
  ['1 dialled in before ratio', { rating: { ...rating, overall: 4, strength: 1 }, shot: { ...shot, yieldG: 15 } },
    keep('dialled_in')],
  ['2 yield up', { shot: { ...shot, yieldG: 20 } }, adjust('ratio_off', 'yield', 20, 36)],
  ['2 yield down before grind', { shot: { ...shot, yieldG: 50, timeS: 20 }, rating: { ...rating, taste: -1 } },
    adjust('ratio_off', 'yield', 50, 36)],
  ['5 sour', { rating: { ...rating, taste: -1, strength: -1 } }, adjust('sour', 'yield', 36, 38)],
  ['6 bitter', { rating: { ...rating, taste: 2, strength: 1 } }, adjust('bitter', 'yield', 36, 34)],
  ['7 weak', { rating: { ...rating, strength: -1 } }, adjust('weak', 'yield', 36, 34)],
  ['8 strong', { rating: { ...rating, strength: 1 } }, adjust('strong', 'yield', 36, 38)],
  ['9 balanced', {}, keep('balanced')],
  ['9 limits_reached', { shot: { ...shot, yieldG: 45 }, rating: { ...rating, taste: -1 } }, keep('limits_reached')],
]
test.each(cases)('row %s', (_, overrides, expected) => {
  expect(suggestNext({ ...base, ...overrides })).toStrictEqual(expected)
})

test.each(['lower', 'higher'] as const)('row 3 sour fast, finerIs %s', finerIs => {
  expect(suggestNext({ ...base, grinder: { ...grinder, finerIs }, shot: { ...shot, timeS: 24.9 },
    rating: { ...rating, taste: -2 } })).toStrictEqual(adjust('sour_fast', 'grind', 12, finerIs === 'lower' ? 11 : 13))
})
test.each(['lower', 'higher'] as const)('row 4 bitter slow, finerIs %s', finerIs => {
  expect(suggestNext({ ...base, grinder: { ...grinder, finerIs }, shot: { ...shot, timeS: 30.1 },
    rating: { ...rating, taste: 1 } })).toStrictEqual(adjust('bitter_slow', 'grind', 12, finerIs === 'lower' ? 13 : 11))
})

test('engine returns a decision without storage metadata', () => {
  expectTypeOf(suggestNext).returns.toEqualTypeOf<SuggestionDecision | null>()
})

test.each([
  ['doseG', { shot: { ...shot, doseG: 0 } }],
  ['grind', { shot: { ...shot, grind: -1 } }],
  ['grind', { shot: { ...shot, grind: 1.001 } }],
  ['timeS', { shot: { ...shot, timeS: 4.9 } }],
  ['timeS', { shot: { ...shot, timeS: undefined } }],
  ['overall', { rating: { ...rating, overall: 7 } }],
  ['stepSize', { grinder: { ...grinder, stepSize: 0 } }],
  ['targetRatio', { targets: { ...base.targets, targetRatio: 5 } }],
  ['targetRatio', { targets: { ...base.targets, targetRatio: '2' } }],
] as const)('invalid stored %s throws for %j', (field, overrides) => {
  const run = () => suggestNext({ ...base, ...overrides } as SuggestInput)
  expect(run).toThrow(DomainInvariantError)
  expect(run).toThrow(field)
})

test('apply copies on keep, accepts stored decisions and rejects mismatched from', () => {
  const copy = applySuggestion(shot, keep('balanced'))
  expect(copy).toEqual(shot)
  expect(copy).not.toBe(shot)
  const stored = { ...adjust('sour', 'yield', 36, 38), shotId: 's', createdAt: '2026-01-02' }
  expect(applySuggestion(shot, stored)).toEqual({ ...shot, yieldG: 38 })
  expect(() => applySuggestion({ ...shot, yieldG: 37 }, stored)).toThrow(DomainInvariantError)
  expect(() => applySuggestion(shot, adjust('sour_fast', 'grind', 3, 2))).toThrow(DomainInvariantError)
})

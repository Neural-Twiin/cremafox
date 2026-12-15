import { expect, test } from 'vitest'
import { suggestNext } from '../../src/index'
import { adjust, base, keep } from './fixture'

const { shot, rating, targets, grinder } = base
test.each([30, 50])('ratio exactly 0.5 away stays inside at %i g', yieldG => {
  expect(suggestNext({ ...base, shot: { ...shot, doseG: 20, yieldG } })).toEqual(keep('balanced'))
})
test.each([29, 51])('ratio 0.55 away is outside at %i g', yieldG => {
  expect(suggestNext({ ...base, shot: { ...shot, doseG: 20, yieldG } })).toEqual(adjust('ratio_off', 'yield', yieldG, 40))
})
test('rounds 42.5 half up to 43', () => {
  expect(suggestNext({ ...base, shot: { ...shot, doseG: 17, yieldG: 20 }, targets: { ...targets, targetRatio: 2.5 } }))
    .toEqual(adjust('ratio_off', 'yield', 20, 43))
})
test.each([
  [25, -1, adjust('sour', 'yield', 36, 38)], [30, 1, adjust('bitter', 'yield', 36, 34)],
] as const)('time %i equals target edge', (timeS, taste, expected) => {
  expect(suggestNext({ ...base, shot: { ...shot, timeS }, rating: { ...rating, taste } })).toEqual(expected)
})

test.each([
  [18, 44, 2, -1, 0, adjust('sour', 'yield', 44, 45)],
  [18, 45, 2, -1, 0, keep('limits_reached')],
  [18, 28, 2, 0, -1, adjust('weak', 'yield', 28, 27)],
  [18, 27, 2, 0, -1, keep('limits_reached')],
  [18.5, 45, 2, -1, 0, adjust('sour', 'yield', 45, 46.2)],
  [18.5, 28, 2, 1, 0, adjust('bitter', 'yield', 28, 27.8)],
  [5, 6, 1, 1, 0, adjust('bitter', 'yield', 6, 5)],
  [17.5, 43, 2, -1, 0, adjust('sour', 'yield', 43, 43.7)],
  [17.5, 43.7, 2, -1, 0, keep('limits_reached')],
  [18.1, 44, 2, -1, 0, adjust('sour', 'yield', 44, 45.2)],
  [30, 119, 4, 0, 1, adjust('strong', 'yield', 119, 120)],
] as const)('band at dose %d yield %d target %d', (doseG, yieldG, targetRatio, taste, strength, expected) => {
  expect(suggestNext({ ...base, shot: { ...shot, doseG, yieldG }, targets: { ...targets, targetRatio },
    rating: { ...rating, taste, strength } })).toEqual(expected)
})

test.each([
  [0.5, 1, null, -1, adjust('sour_fast', 'grind', 0.5, 0)],
  [12, 1, 12, -1, adjust('sour', 'yield', 36, 38)],
  [999.99, 0.01, null, 1, adjust('bitter_slow', 'grind', 999.99, 1000)],
  [1000, 0.01, null, 1, adjust('bitter', 'yield', 36, 34)],
  [1000, 1000, null, -1, adjust('sour_fast', 'grind', 1000, 0)],
] as const)('clamp or skip at grind %d step %d', (grind, stepSize, minSetting, taste, expected) => {
  expect(suggestNext({ ...base, shot: { ...shot, grind, timeS: taste < 0 ? 20 : 40 },
    rating: { ...rating, taste }, grinder: { ...grinder, stepSize, minSetting } })).toEqual(expected)
})

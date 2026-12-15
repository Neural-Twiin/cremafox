import { expect, test } from 'vitest'
import { suggestNext } from '../../src/index'
import { adjust, base, keep } from './fixture'

const example = {
  ...base,
  shot: { grind: 12, doseG: 5, yieldG: 5, timeS: 27 },
  rating: { taste: 1, strength: 0, overall: 2 },
}

test('worked example, limits at target 1.0', () => {
  expect(suggestNext({ ...example, targets: { ...base.targets, targetRatio: 1 } })).toEqual(keep('limits_reached'))
})
test('worked example, default target 2.0', () => {
  expect(suggestNext(example)).toEqual(adjust('ratio_off', 'yield', 5, 10))
})

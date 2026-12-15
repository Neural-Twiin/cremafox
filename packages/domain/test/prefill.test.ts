import { expect, test } from 'vitest'
import { DomainInvariantError, recheckPrefill } from '../src/index'

const recipe = Object.freeze({ grinderId: 'g', grind: 12, doseG: 18, yieldG: 36 })
const grinder = { id: 'g', name: 'Mill', minSetting: null, maxSetting: null, archivedAt: null }

test('valid prefill without time stays intact', () => {
  const output = recheckPrefill(recipe, grinder)
  expect(output).toStrictEqual({ recipe, flags: [] })
  expect(output.recipe).not.toBe(recipe)
})
test.each([[13, null], [null, 10], [5, 10]])('preserves and flags grind against %s to %s', (min, max) => {
  expect(recheckPrefill(recipe, { ...grinder, minSetting: min, maxSetting: max })).toStrictEqual({
    recipe, flags: [{ kind: 'grind_out_of_range', value: 12, min, max }],
  })
})
test('archive clears only grinder and grind, retaining the hint', () => {
  expect(recheckPrefill(recipe, { ...grinder, maxSetting: 10, archivedAt: '2026-01-01' })).toStrictEqual({
    recipe: { grinderId: null, grind: null, doseG: 18, yieldG: 36 },
    flags: [{ kind: 'grinder_archived', previousGrind: 12, grinderName: 'Mill' }],
  })
})
test.each([{ grind: -1 }, { grind: 1.001 }, { doseG: 0 }, { yieldG: 121 }, { grinderId: 'other' }])(
  'rejects invalid prefill %j', change => {
    expect(() => recheckPrefill({ ...recipe, ...change }, grinder)).toThrow(DomainInvariantError)
  })

test('rejects corrupt current bounds before flagging the recipe', () => {
  expect(() => recheckPrefill(recipe, { ...grinder, maxSetting: -1 })).toThrow(DomainInvariantError)
})

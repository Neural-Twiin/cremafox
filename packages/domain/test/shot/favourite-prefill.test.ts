import { expect, test } from 'vitest'
import { DomainInvariantError, favouritePrefill, prefillSource } from '../../src/index'

const shotGrinder = { id: 'g', householdId: 'h', version: 1, name: 'G', createdAt: '', updatedAt: '',
  archivedAt: null, minSetting: null, maxSetting: null, finerIs: 'higher' as const, stepSize: 1 }
const favourite = { id: 'f', shotId: 's', coffeeId: 'c', personId: 'p', activeFrom: '', replacedAt: null, createdAt: '' }
const recipe = { grinderId: 'g', grind: 12, doseG: 18.5, yieldG: 36.7 }
const input = { favourite, shotGrinder, activeGrinders: [shotGrinder], bagCoffeeId: 'c',
  shot: { ...recipe, id: 's', bagId: 'x', personId: 'p', createdAt: '', timeS: 27, note: 'note' } }

test('AC23 newest on bag wins, then favourite, then empty', () => {
  expect(prefillSource(input.shot, favourite)).toEqual({ kind: 'sameBag', entry: input.shot })
  expect(prefillSource(undefined, favourite)).toEqual({ kind: 'favourite', entry: favourite })
  expect(prefillSource(undefined, undefined)).toEqual({ kind: 'empty' })
  expect(favouritePrefill(input)).toEqual({ recipe, flags: [], changed: null })
})
test.each([[null,10],[13,null]] as const)('AC23 outside [%s,%s]', (min,max) => {
  expect(favouritePrefill({ ...input, shotGrinder: { ...shotGrinder, minSetting: min, maxSetting: max } }))
    .toEqual({ recipe, flags: [{ kind: 'grind_out_of_range', value: 12, min, max }], changed: null })
})
test('AC23 archived grinder clears both settings', () => {
  expect(favouritePrefill({ ...input, activeGrinders: [], shotGrinder: { ...shotGrinder, archivedAt: 'today' } }))
    .toEqual({ recipe: { ...recipe, grinderId: null, grind: null },
      flags: [{ kind: 'grinder_archived', previousGrind: 12, grinderName: 'G' }], changed: null })
})
test.each([{ replacedAt: 'today' }, { shotId: 'x' }, { personId: 'x' }, { coffeeId: 'x' }])(
  'AC23 rejects inconsistent favourite %j', change => {
    expect(() => favouritePrefill({ ...input, favourite: { ...favourite, ...change } })).toThrow(DomainInvariantError)
  })
test('AC23 rejects inconsistent equipment', () => {
  expect(() => favouritePrefill({ ...input, activeGrinders: [{ id: 'x' }] })).toThrow(DomainInvariantError)
  expect(() => favouritePrefill({ ...input, shotGrinder: { ...shotGrinder, id: 'x' } })).toThrow(DomainInvariantError)
})

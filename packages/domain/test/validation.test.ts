import { expect, test } from 'vitest'
import {
  checkNewShotEquipment, checkRecipeCore, checkStoredShot, validateBag, validateCoffee,
  validateGrinder, validateHousehold, validatePerson, validateRating, validateShotRecipe,
} from '../src/index'

const shot = { grind: 12, doseG: 18, yieldG: 36, timeS: 27 }
const bounds = { minSetting: null, maxSetting: null }

test('all failing fields, one issue each, with precision before range', () => {
  expect(validateShotRecipe({ doseG: ' ', yieldG: Infinity, timeS: 4.99, grind: -1, note: 'a'.repeat(501) },
    { ...bounds, minSetting: 2 })).toEqual({ ok: false, issues: [
    { field: 'grind', code: 'out_of_range' }, { field: 'doseG', code: 'required' },
    { field: 'yieldG', code: 'invalid_number' }, { field: 'timeS', code: 'too_many_decimals' },
    { field: 'note', code: 'too_long' },
  ] })
})

test.each([
  ['grind', 0, 1000, 0.01], ['doseG', 5, 30, 0.1], ['yieldG', 5, 120, 0.1], ['timeS', 5, 120, 0.1],
] as const)('inclusive %s range and precision', (field, min, max, step) => {
  const check = (value: number) => validateShotRecipe({ ...shot, [field]: value }, bounds)
  for (const x of [min, min + step, max]) expect(check(x).ok).toBe(true)
  for (const x of [min - step, max + step]) {
    expect(check(x)).toEqual({ ok: false, issues: [{ field, code: 'out_of_range' }] })
  }
  expect(check(step / 10)).toEqual({ ok: false, issues: [{ field, code: 'too_many_decimals' }] })
})

test('new shots require time and current bounds, stored shots need time, prefills need neither', () => {
  const core = { grind: 12, doseG: 18, yieldG: 36 }
  expect(checkRecipeCore(core)).toEqual({ ok: true, value: core })
  expect(checkStoredShot(core).ok).toBe(false)
  expect(validateShotRecipe(core, bounds)).toEqual({ ok: false, issues: [{ field: 'timeS', code: 'required' }] })
  expect(checkStoredShot(shot)).toEqual({ ok: true, value: shot })
  expect(validateShotRecipe(shot, { ...bounds, maxSetting: 10 })).toEqual({ ok: false, issues: [
    { field: 'grind', code: 'grind_out_of_range', min: null, max: 10 },
  ] })
  expect(validateShotRecipe(shot, { minSetting: 12, maxSetting: 13 }).ok).toBe(true)
})

test('trimmed Unicode code points, optional blanks, and comma decimals', () => {
  const note = '☕'.repeat(499) + '😀'
  expect(validateShotRecipe({ ...shot, note: ' ' + note, doseG: '18,5' }, bounds)).toEqual({
    ok: true, value: { ...shot, doseG: 18.5, note },
  })
  expect(validateShotRecipe({ ...shot, note: note + '😀' }, bounds).ok).toBe(false)
  expect(validateShotRecipe({ ...shot, note: ' ' }, bounds)).toEqual({ ok: true, value: { ...shot, note: null } })
  const name = '😀'.repeat(60)
  expect(validateHousehold({ name: name + ' ' })).toEqual({ ok: true, value: { name } })
  expect(validateHousehold({ name: name + '!' }).ok).toBe(false)
  expect(validateHousehold({ name: '  ' }).ok).toBe(false)
  expect(validateGrinder({ name: name + '!', stepSize: 1, finerIs: 'higher' }).ok).toBe(false)
  expect(validateCoffee({ name, roaster: ' A ', origin: ' ', process: ' dry ' })).toEqual({
    ok: true, value: { name, roaster: 'A', origin: null, process: 'dry', roastLevel: null },
  })
  for (const field of ['name', 'roaster', 'origin', 'process', 'roastLevel']) {
    expect(validateCoffee({ name, roaster: name, [field]: name + '!' }).ok).toBe(false)
  }
  expect(validateCoffee({ name, roaster: ' ' }).ok).toBe(false)
})

test('person targets, language and name', () => {
  const person = { displayName: 'A'.repeat(40), language: 'fr', targetRatio: 1, targetTimeMinS: 10, targetTimeMaxS: 11 }
  expect(validatePerson(person)).toEqual({ ok: true, value: person })
  expect(validatePerson({ ...person, targetRatio: 4, targetTimeMinS: 60, targetTimeMaxS: 90, language: 'en' }).ok).toBe(true)
  for (const change of [{ displayName: 'a'.repeat(41) }, { language: 'de' }, { targetRatio: 0.9 },
    { targetRatio: 4.1 }, { targetTimeMinS: 9 }, { targetTimeMinS: 61, targetTimeMaxS: 80 },
    { targetTimeMaxS: 91 }, { targetTimeMaxS: 10 }, { targetTimeMaxS: 25.5 }, { targetRatio: '2,12' }]) {
    expect(validatePerson({ ...person, ...change }).ok).toBe(false)
  }
})

test('optional real calendar dates including leap days, without a clock', () => {
  expect(validateBag({ roastDate: ' ', openedDate: '2400-02-29' })).toEqual({
    ok: true, value: { roastDate: null, openedDate: '2400-02-29' },
  })
  for (const date of ['1900-02-29', '2026-04-31', '2025-1-1', '2026-13-01', '0000-01-01', 42]) {
    expect(validateBag({ roastDate: date, openedDate: date })).toEqual({ ok: false, issues: [
      { field: 'roastDate', code: 'invalid_date' }, { field: 'openedDate', code: 'invalid_date' },
    ] })
  }
})

test.each([['taste', -2, 2], ['strength', -1, 1], ['overall', 1, 5]] as const)(
  'integer rating %s', (field, min, max) => {
    const valid = (value: number) => validateRating({ taste: 0, strength: 0, overall: 3, [field]: value }).ok
    for (const x of [min, max]) expect(valid(x)).toBe(true)
    for (const x of [min - 1, min + 0.5, max + 1]) expect(valid(x)).toBe(false)
  })

test('new shots require active equipment, grinder first', () => {
  const active = { archivedAt: null }
  const archived = { archivedAt: '2026-01-01' }
  const equipment = { grinder: active, bag: active, coffee: active }
  expect(checkNewShotEquipment(equipment)).toBeNull()
  for (const field of ['bag', 'coffee']) {
    expect(checkNewShotEquipment({ ...equipment, [field]: archived })).toEqual({ code: 'archived_equipment', which: 'bag' })
  }
  expect(checkNewShotEquipment({ grinder: archived, bag: archived, coffee: active }))
    .toEqual({ code: 'archived_equipment', which: 'grinder' })
})

import { expect, test } from 'vitest'
import { validateGrinder } from '../src/index'

const grinder = { name: 'Mill', finerIs: 'lower', stepSize: 1 }
const range = (field: string) => ({ field, code: 'out_of_range' })

test.each([
  ['max −1 alone', { maxSetting: -1 }, [range('maxSetting')]],
  ['min −2 alone', { minSetting: '-2' }, [range('minSetting')]],
  ['min −2 and max −1', { minSetting: -2, maxSetting: -1 }, [range('minSetting'), range('maxSetting')]],
  ['both invalid and inverted', { minSetting: -1, maxSetting: -2 }, [range('minSetting'), range('maxSetting')]],
  ['equal', { minSetting: 1, maxSetting: 1 }, [{ field: 'maxSetting', code: 'min_not_below_max' }]],
  ['inverted', { minSetting: 2, maxSetting: 1 }, [{ field: 'maxSetting', code: 'min_not_below_max' }]],
  ['zero step', { stepSize: 0 }, [range('stepSize')]],
  ['negative step', { stepSize: -1 }, [range('stepSize')]],
  ['missing direction', { finerIs: undefined }, [{ field: 'finerIs', code: 'required' }]],
  ['unknown direction', { finerIs: 'left' }, [{ field: 'finerIs', code: 'invalid_choice' }]],
] as const)('grinder rejects %s', (_, input, issues) => {
  expect(validateGrinder({ ...grinder, ...input })).toEqual({ ok: false, issues })
})

test.each(['minSetting', 'maxSetting', 'stepSize'])('%s accepts 1000 but rejects 1000.01', field => {
  expect(validateGrinder({ ...grinder, [field]: 1000 }).ok).toBe(true)
  expect(validateGrinder({ ...grinder, [field]: 1000.01 })).toEqual({ ok: false, issues: [range(field)] })
})

test('smallest step, zero bound and blank bound', () => {
  expect(validateGrinder({ ...grinder, stepSize: '0,01', minSetting: ' ', maxSetting: 0 })).toEqual({
    ok: true, value: { ...grinder, stepSize: 0.01, minSetting: null, maxSetting: 0 },
  })
})

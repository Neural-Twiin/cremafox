import { expect, test } from 'vitest'
import { FIELD_RULES } from '@crema/domain'
import { personFormDefaults, step } from '../src/screens/person-form-model'

test('AC12.3 personFormDefaults and step come from FIELD_RULES', () => {
  expect(personFormDefaults()).toEqual({
    targetRatio: FIELD_RULES.targetRatio.default,
    targetTimeMinS: FIELD_RULES.targetTimeMinS.default,
    targetTimeMaxS: FIELD_RULES.targetTimeMaxS.default,
  })
  expect(step).toBe(10 ** -FIELD_RULES.targetRatio.maxDecimals)
})

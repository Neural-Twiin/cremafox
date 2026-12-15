import { expect, test } from 'vitest'
import {
  ISSUE_CATALOGUE, messageFor, validateGrinder, validateHousehold, validateShotRecipe,
  type ValidationResult,
} from '@crema/domain'
import { initI18n } from '../src/i18n'
import { formatIssue } from '../src/i18n/format-issue'
import en from '../src/i18n/locales/en.json'
import fr from '../src/i18n/locales/fr.json'

const shot = { doseG: 18, yieldG: 36, grind: 12, timeS: 27 }
const bounds = { minSetting: null, maxSetting: null }

function issue(result: ValidationResult<unknown>) {
  if (result.ok || result.issues.length !== 1) throw new Error('Expected one validation issue')
  return result.issues[0]!
}

test.each([
  ['fr', 'Saisissez une dose de 5 à 30\u00a0g.', 'Poids en tasse (g)', 'Nom du foyer', '18,5', '1\u202f000'],
  ['en', 'Enter a dose from 5 to 30 g.', 'Yield in cup (g)', 'Household name', '18.5', '1,000'],
] as const)('X8 %s 4,5 → %s', async (lang, sentence, yieldLabel, name, example, limit) => {
  const t = await initI18n(lang)
  const locale = lang === 'fr' ? fr : en
  const render = (input: Partial<Record<keyof typeof shot, unknown>>) =>
    formatIssue(t, issue(validateShotRecipe({ ...shot, ...input }, bounds)))
  expect(render({ doseG: '4,5' })).toBe(sentence)
  expect(render({ doseG: 'abc' })).toContain(example)
  expect(render({ doseG: '' })).toContain(locale.shot.dose)
  expect(render({ doseG: '' })).not.toContain('doseG')
  expect(render({ yieldG: '' })).toContain(yieldLabel)
  expect(formatIssue(t, issue(validateHousehold({ name: ' ' })))).toContain(name)
  if (lang === 'fr') {
    expect(formatIssue(t, { field: 'targetRatio', code: 'out_of_range' })).toContain('1,0 à 4,0')
  }
  expect(render({ grind: 1000.01 })).toContain(limit)
  for (const field of ['stepSize', 'minSetting', 'maxSetting']) {
    const result = validateGrinder({ name: 'Mill', finerIs: 'lower', stepSize: 1, [field]: 1000.01 })
    expect(formatIssue(t, issue(result))).toContain(limit)
  }
  for (const item of ISSUE_CATALOGUE) {
    const { fieldLabelKey, key } = messageFor(item)
    const [group, field] = fieldLabelKey.split('.')
    const label = (locale as Record<string, Record<string, unknown>>)[group!]![field!]
    expect(typeof label === 'string' && label.trim()).toBeTruthy()
    expect(label).not.toBe(fieldLabelKey)
    const text = formatIssue(t, item)
    expect(text.trim()).toBeTruthy()
    expect(text).not.toBe(key)
    expect(text).not.toMatch(/[{}]/)
  }
})

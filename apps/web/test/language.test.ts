import { test, expect } from 'vitest'
import { resolveLanguage } from '../src/i18n/language'

test.each([
  [['de-DE', 'fr-CA', 'en'], null, 'fr'],
  [['de'], null, 'en'],
  [['en-GB', 'fr'], null, 'en'],
  [['en'], 'fr', 'fr'],
  [['fr'], 'es', 'fr'],
] as const)('AC10.1 resolve %j with storage %s → %s', (languages, stored, result) => {
  expect(resolveLanguage(languages, stored)).toBe(result)
})

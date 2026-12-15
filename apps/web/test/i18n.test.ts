import i18next from 'i18next'
import { expect, test } from 'vitest'
import { initI18n } from '../src/i18n'
import fr from '../src/i18n/locales/fr.json'

test('French uses the translated tagline and ICU plural rules', async () => {
  const t = await initI18n('fr')
  expect(t('app.tagline')).toBe(fr.app.tagline)
  i18next.addResource('fr', 'translation', 'cups', '{count, plural, one {# tasse} other {# tasses}}')
  expect(t('cups', { count: 0 })).toBe('0 tasse')
  expect(t('cups', { count: 2 })).toBe('2 tasses')
})

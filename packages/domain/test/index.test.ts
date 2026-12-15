import { expect, test } from 'vitest'
import { SUPPORTED_LOCALES } from '../src/index'

test('supports English and French', () => {
  expect(SUPPORTED_LOCALES).toEqual(['en', 'fr'])
})

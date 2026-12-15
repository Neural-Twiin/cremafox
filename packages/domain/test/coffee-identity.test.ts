import { expect, test } from 'vitest'
import { coffeeIdentityKey as key } from '../src/index'

test('AC7 coffee identity ignores accents, case, surrounding and repeated whitespace', () => {
  expect(key(' Café\t Saint-Henri ', ' DÉCAFE\u0301INÉ')).toBe(key('cafe saint-henri', 'decafeine'))
})

test('AC7 identity keeps even control characters and JSON punctuation inside their field', () => {
  for (const separator of ['', '\u0000', '"', '\\']) {
    expect(key('a' + separator + 'b', 'c')).not.toBe(key('a', 'b' + separator + 'c'))
  }
})

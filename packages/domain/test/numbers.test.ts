import { expect, test } from 'vitest'
import { parseDecimal } from '../src/index'

const parse = (input: unknown) => parseDecimal(input, { maxDecimals: 1 })

test.each([
  ['18,5', 18.5], ['18.5', 18.5], ['18', 18], ['0,5', 0.5], [',5', 0.5],
  ['18.', 18], [' \u00a018,5\u202f ', 18.5], ['-2', -2], ['-0', 0], [-0, 0],
])('parses %j', (input, value) => expect(parse(input)).toEqual({ ok: true, value }))

test.each(['', '  ', undefined, null])('requires a value for %j', input => {
  expect(parse(input)).toEqual({ ok: false, code: 'required' })
})
test.each(['abc', '1e2', '+5', '1,234.5', '1.234,5', '1 234', '18,5,0', '18..5', '−5',
  'NaN', 'Infinity', '１８', '.', '-', true, NaN, Infinity, -Infinity, '9'.repeat(400),
])('rejects invalid number %s', input => {
  expect(parse(input)).toEqual({ ok: false, code: 'invalid_number' })
})
test.each(['18,55', '18.50', 18.55, 1e-8])('never rounds %j', input => {
  expect(parse(input)).toEqual({ ok: false, code: 'too_many_decimals' })
})

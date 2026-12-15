import { expect, test } from 'vitest'
import { ISSUE_CATALOGUE, messageFor } from '../src/index'

test('issue catalogue keeps parameters numeric and labels translatable', () => {
  for (const issue of ISSUE_CATALOGUE) {
    const { key, params, fieldLabelKey } = messageFor(issue)
    expect(key).toMatch(/^valid\./)
    expect(fieldLabelKey).not.toContain('undefined')
    expect(Object.values(params).every(Number.isFinite)).toBe(true)
  }
})

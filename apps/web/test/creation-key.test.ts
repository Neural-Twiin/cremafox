import { test, expect, vi } from 'vitest'
import { newCreationKey } from '../src/session/creation-key'

test('AC16.12 unique lowercase hex keys with only getRandomValues', () => {
  vi.stubGlobal('crypto', { getRandomValues: crypto.getRandomValues.bind(crypto) })
  try {
    const first = newCreationKey()
    expect(first).toMatch(/^[0-9a-f]{32}$/)
    expect(newCreationKey()).not.toBe(first)
  } finally {
    vi.unstubAllGlobals()
  }
})

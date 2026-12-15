import { expect, test, vi } from 'vitest'
import { createKey } from '../src/equipment/create-submission'

test('AC8a LAN keys need only getRandomValues', () => {
  vi.stubGlobal('crypto', { getRandomValues: crypto.getRandomValues.bind(crypto) })
  try {
    const a = createKey()
    expect(a).toMatch(/^[a-f0-9]{32}$/)
    expect(createKey()).not.toBe(a)
  } finally { vi.unstubAllGlobals() }
})

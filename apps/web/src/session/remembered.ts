type Key = 'crema.deviceLanguage' | 'crema.lastPersonId'

export function remembered(key: Key) {
  try {
    return localStorage.getItem(key)
  } catch {
    return null // Private browsing may deny even read access.
  }
}

export function remember(key: Key, value: string | null) {
  try {
    if (value === null) localStorage.removeItem(key)
    else localStorage.setItem(key, value)
  } catch {
    console.warn('Device preference unavailable:', key)
  }
}

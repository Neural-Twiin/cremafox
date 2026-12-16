import { randomUUID } from 'node:crypto'
import { expect } from 'vitest'

export async function signIn({ baseURL, username, password }: {
  baseURL: string, username: string, password: string
}, existingPerson?: string) {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' }
  async function request(path: string, body?: object, method = body ? 'POST' : 'GET') {
    const response = await fetch(baseURL + '/api/' + path, {
      method, headers: { ...headers, 'Idempotency-Key': randomUUID() }, body: JSON.stringify(body),
    })
    expect(response.ok, path + ' returned ' + response.status).toBe(true)
    if (path === 'auth/login') {
      const cookie = response.headers.get('set-cookie')?.split(';')[0]
      if (!cookie) throw new Error('Missing household session')
      headers.Cookie = cookie
    }
    return response.json()
  }
  const { selectionRevision } = await request('auth/login', { username, password })
  const personId: string = existingPerson ?? (await request('people', { displayName: 'Alex', language: 'en' })).id
  await request('session/person', { personId, expectedRevision: selectionRevision })
  headers['X-Crema-Person'] = personId
  return {
    personId,
    async equipment() {
      const { id: grinderId } = await request('grinders', { name: 'Mill', finerIs: 'higher' })
      const bag = await request('bags', { newCoffee: { name: 'Kenya', roaster: 'Traffic' } })
      return { grinderId, bagId: bag.id, bagVersion: bag.version }
    },
    async record(equipment: object, note: string): Promise<string> {
      return (await request('shots', { ...equipment, grind: 12, doseG: 18, yieldG: 36, timeS: 20, note })).id
    },
    async promote(id: string) {
      await request('shots/' + id + '/rating', { taste: -1, strength: 0, overall: 3, expectedOpId: null }, 'PUT')
      await request('shots/' + id + '/favourite', { expectedFavouriteId: null }, 'PUT')
    },
    async verify(bagId: string, first: string, second?: string) {
      const shots = await request('shots?bagId=' + bagId)
      expect(shots).toMatchObject([
        ...(second ? [{ id: second, note: 'S2' }] : []),
        { id: first, note: 'S1', rating: { taste: -1, strength: 0, overall: 3 } },
      ])
      expect(await request('favourites')).toMatchObject([{ shotId: first }])
    },
  }
}

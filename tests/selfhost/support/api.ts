import { randomUUID } from 'node:crypto'
import { expect } from 'vitest'

type Login = {
  baseURL: string, username: string, password: string
}

export async function loginStatus({ baseURL, username, password }: Login) {
  const response = await fetch(baseURL + '/api/auth/login', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username, password }),
  })
  return response.status
}

export async function signIn({ baseURL, username, password }: Login, existingPerson?: string) {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' }
  async function request(path: string, body?: object, method = body ? 'POST' : 'GET', status?: number) {
    const response = await fetch(baseURL + '/api/' + path, {
      method, headers: { ...headers, 'Idempotency-Key': randomUUID() }, body: JSON.stringify(body),
    })
    if (status !== undefined) expect(response.status, path).toBe(status)
    else expect(response.ok, path + ' returned ' + response.status).toBe(true)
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
    get(path: string, status?: number) {
      return request(path, undefined, 'GET', status)
    },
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

import { expect, onTestFinished } from 'vitest'
import { createApp } from '../../src/app'
import { connect, type Db, open } from '../../src/persistence/open'
import * as t from '../../src/persistence/schema'
import { api, client, credentials, secret, staticRoot } from '../fixtures/api'
import { id, household, createdAt } from '../fixtures/entities'

export const names = { roaster: 'Pilot Coffee', name: 'Guji Hambela' }
export const mill = { name: 'Mill', finerIs: 'lower' }
export const v1 = { expectedVersion: 1 }
export const key = () => ({ 'Idempotency-Key': id() })
export const selection = (coffeeId: string, expectedCoffee = names) => ({ coffeeId, expectedCoffee })
export function snapshot(db: Db) {
  return [t.grinders, t.coffees, t.bags, t.shots].map(table => db.select().from(table).all())
}

export function second(db: Db) {
  const other = connect(open(db.$client.name, false))
  onTestFinished(() => { other.$client.close() })
  return client(createApp({ db: other, staticRoot, secret, now: () => Date.parse(createdAt) }))
}

export function otherHousehold(db: Db) {
  const householdId = id()
  const username = 'other'
  db.insert(t.households).values({ ...household, id: householdId }).run()
  db.insert(t.logins).values({ ...db.select().from(t.logins).get()!, householdId, id: id(), username }).run()
  return { ...credentials, username }
}

export async function fixture(beforeCreateTransaction?: () => Promise<void>) {
  const { request, signIn, db } = await api({ now: () => Date.parse(createdAt), beforeCreateTransaction })
  const cookie = await signIn()
  function send(path: string, data?: object, method?: string, headers = key()) {
    return request('/api/' + path, cookie, data, headers, method)
  }
  async function ok(path: string, data?: object, method?: string, status = data && !method ? 201 : 200) {
    const res = await send(path, data, method)
    expect(res.status, path).toBe(status)
    return res.status === 204 ? null : res.json()
  }
  return { db, cookie, send, ok, request, signIn }
}

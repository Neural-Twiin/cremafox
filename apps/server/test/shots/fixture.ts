import { randomBytes } from 'node:crypto'
import { expect } from 'vitest'
import { api } from '../fixtures/api'
import { createdAt } from '../fixtures/entities'
import { names } from '../equipment/fixture'
import * as t from '../../src/persistence/schema'

export const key = () => randomBytes(16).toString('hex')
export const answers = { taste: -1, strength: 0, overall: 3, expectedOpId: null }
export const values = { grind: 12, doseG: 18, yieldG: 36, timeS: 20, note: null }
export async function fixture(options: Parameters<typeof api>[0] = {}) {
  let time = Date.parse(createdAt)
  const { request, db, signIn } = await api({ now: () => time, ...options })
  async function profile(displayName: string) {
    const cookie = await signIn()
    const person = await request('/api/people',cookie,{ displayName,language: 'en' },{ 'Idempotency-Key': key() })
    const { id } = await person.json()
    expect((await request('/api/session/person',cookie,{ personId: id,expectedRevision: 0 })).status).toBe(200)
    function send(path: string, data?: object, method?: string, op = key()) {
      return request('/api/'+path,cookie,data,{ 'X-Crema-Person': id,...(op ? { 'Idempotency-Key': op } : {}) },method)
    }
    async function ok(path: string, data?: object, method?: string, op?: string) {
      const r = await send(path,data,method,op)
      expect(r.ok, path + ' ' + r.status).toBe(true)
      return r.status === 204 ? undefined : r.json()
    }
    const edit = async (path: string, changes: object) =>
      ok(path,{ expectedVersion: (await ok(path)).version,...changes },'PATCH')
    const archive = async (path: string, undo = false) =>
      ok(path+(undo ? '/unarchive' : '/archive'),{ expectedVersion: (await ok(path)).version })
    return { id, send, ok, edit, archive, cookie, request }
  }
  const a = await profile('A')
  const grinder = await a.ok('grinders',{ name: 'Mill',finerIs: 'higher' })
  const bag = await a.ok('bags',{ newCoffee: names })
  const body = { ...values, grinderId: grinder.id, bagId: bag.id, bagVersion: 1 }
  const log = (changes = {}) => a.ok('shots',{ ...body,...changes })
  const rate = (id: string, changes = {}, op = key()) =>
    a.ok('shots/'+id+'/rating',{ ...answers,...changes },'PUT',op)
  const rows = () => ({ shots: db.select().from(t.shots).all(), ratings: db.select().from(t.ratings).all(),
    suggestions: db.select().from(t.suggestions).all() })
  return { ...a, body, db, signIn, profile, log, rate, rows, advance: () => new Date(++time).toISOString(),
    g: 'grinders/'+grinder.id, b: 'bags/'+bag.id, c: 'coffees/'+bag.coffee.id,
    next: () => a.ok('next-shot?bagId='+bag.id), list: () => a.ok('shots?bagId='+bag.id) }
}

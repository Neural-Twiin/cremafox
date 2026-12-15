import { expect, test } from 'vitest'
import { creationKeys } from '../../src/persistence/schema'
import { failure } from '../fixtures/api'
import { id } from '../fixtures/entities'
import { fixture, key, names, mill, second, selection, otherHousehold, snapshot, v1 } from './fixture'

for (const mode of ['grinder', 'existing', 'new']) {
  const path = mode === 'grinder' ? 'grinders' : 'bags'
  test('AC8 ' + mode + ' same-key race inside lock, current DTO and replay after delete', async () => {
    let interleave: (() => Promise<void>) | undefined
    const { db, request, cookie, ok } = await fixture(async () => interleave?.())
    const peer = second(db)
    const data = mode === 'existing' ? selection((await ok('bags', { newCoffee: names })).coffeeId)
      : mode === 'new' ? { newCoffee: names } : mill
    const headers = key()
    const post = (body: object, source = request) => source('/api/' + path, cookie, body, headers)
    const count = (await ok(path)).length
    let winner
    interleave = async () => {
      const res = await post(data, peer.request)
      expect(res.status).toBe(201)
      winner = await res.json()
    }
    const response = await post(data)
    expect(response.status).toBe(200)
    const row = await response.json()
    expect(row).toEqual(winner)
    expect(JSON.stringify(row)).not.toContain(headers['Idempotency-Key'])
    interleave = undefined
    expect(await ok(path)).toHaveLength(count + 1)
    if (mode === 'new') expect(await ok('coffees')).toHaveLength(1)
    const url = path + '/' + row.id
    const current = await ok(url + '/archive', v1, 'POST')
    expect(await (await post({ invalid: true })).json()).toEqual(current)
    await ok(url, { expectedVersion: 2 }, 'DELETE', 204)
    const before = snapshot(db)
    await failure(await post(data), 410, 'created_then_deleted')
    expect(snapshot(db)).toEqual(before)
    expect(db.select().from(creationKeys).all()).toContainEqual(expect.objectContaining({ recordId: row.id }))
  })
}

for (const [path, data] of [['grinders', mill], ['bags', { newCoffee: names }]] as const) {
  test('AC8 ' + path + ' concurrent requests, household isolation and invalid keys', async () => {
    const { request, signIn, db, cookie, ok } = await fixture()
    const url = '/api/' + path
    for (const value of ['', 'x', 'x'.repeat(65)]) {
      await failure(await request(url, cookie, data, value ? { 'Idempotency-Key': value } : {}),
        400, 'idempotency_key_required')
    }
    const headers = key()
    await failure(await request(url, '', data, headers), 401, 'unauthenticated')
    expect(db.select().from(creationKeys).all()).toEqual([])
    expect(await ok(path)).toEqual([])
    const other = await signIn(otherHousehold(db))
    const [a, b] = await Promise.all([request(url, cookie, data, headers), second(db).request(url, cookie, data, headers)])
    expect([a.status, b.status].sort()).toEqual([200, 201])
    const first = await a.json()
    expect(await b.json()).toEqual(first)
    expect(await ok(path)).toEqual([first])
    const created = await request(url, other, data, headers)
    expect(created.status).toBe(201)
    const next = await created.json()
    expect(next.id).not.toBe(first.id)
    expect(await (await request(url, other, {}, headers)).json()).toEqual(next)
    expect(await (await request(url, cookie, {}, headers)).json()).toEqual(first)
    await failure(await request(url + '/' + next.id, cookie), 404, 'not_found')
  })
}

test('AC8 keys scoped by endpoint, each refusal commits only a retired key', async () => {
  const { db, send, ok } = await fixture()
  const headers = key()
  expect((await send('grinders', mill, 'POST', headers)).status).toBe(201)
  const b = await send('bags', { newCoffee: names }, 'POST', headers)
  expect(b.status).toBe(201)
  const { coffeeId } = await b.json()
  await ok('coffees/' + coffeeId + '/archive', v1, 'POST')
  for (const [path, data, code] of [
    ['grinders', { ...mill, minSetting: -1 }, 'validation_failed'],
    ['bags', {}, 'validation_failed'], ['bags', { newCoffee: names }, 'coffee_exists'],
    ['bags', selection(id()), 'coffee_gone'], ['bags', selection(coffeeId), 'coffee_archived'],
    ['bags', selection(coffeeId, { ...names, name: 'old' }), 'coffee_changed'],
  ] as const) {
    const before = snapshot(db)
    const keys = () => db.select().from(creationKeys).all()
    const prior = keys()
    const fresh = key()
    const response = await send(path, data, 'POST', fresh)
    expect((await response.json()).error.code).toBe(code)
    await failure(await send(path, mill, 'POST', fresh), 409, 'idempotency_key_retired')
    expect(snapshot(db)).toEqual(before)
    expect(keys()).toEqual([...prior, expect.objectContaining({ outcome: 'refused', recordId: null, key: fresh['Idempotency-Key'] })])
  }
})

test('AC8 held original cannot commit after retry retires the key', async () => {
  let hold = false
  let entered!: () => void, release!: () => void
  const ready = new Promise<void>(resolve => { entered = resolve })
  const paused = new Promise<void>(resolve => { release = resolve })
  const { ok, send } = await fixture(async () => {
    if (hold) { hold = false; entered(); await paused }
  })
  const { coffeeId, id: bagId } = await ok('bags', { newCoffee: names })
  await ok('bags/' + bagId, v1, 'DELETE', 204)
  const path = 'coffees/' + coffeeId
  const data = { ...selection(coffeeId), roastDate: '2026-11-01' }
  const headers = key()
  hold = true
  const pending = send('bags', data, 'POST', headers)
  await ready
  await ok(path + '/archive', v1, 'POST')
  await failure(await send('bags', data, 'POST', headers), 422, 'coffee_archived', { coffeeId })
  await ok(path + '/unarchive', { expectedVersion: 2 }, 'POST')
  release()
  await failure(await pending, 409, 'idempotency_key_retired')
  expect(await ok('bags')).toEqual([])
  const bag = await ok('bags', { ...data, roastDate: '2026-11-02' })
  expect(await ok('bags')).toEqual([bag])
  expect(bag.roastDate).toBe('2026-11-02')
})

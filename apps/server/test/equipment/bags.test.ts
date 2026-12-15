import { expect, test } from 'vitest'
import * as tables from '../../src/persistence/schema'
import { failure } from '../fixtures/api'
import { seed } from '../fixtures/db'
import { bag, coffee, createdAt, grinder, id, person, shot } from '../fixtures/entities'
import { fixture, key, mill, names, otherHousehold, second, selection, snapshot, v1 } from './fixture'

test('AC2 dates round-trip and multiple bags share a coffee', async () => {
  const { ok, send } = await fixture()
  const b = await ok('bags', { newCoffee: names })
  expect(b).toEqual({ id: expect.any(String), coffeeId: b.coffee.id, roastDate: null, openedDate: null,
    archivedAt: null, version: 1, createdAt, updatedAt: createdAt, hasShots: false,
    coffee: { id: expect.any(String), ...names, archivedAt: null, version: 1 } })
  const path = 'bags/' + b.id
  expect(await ok(path)).toEqual(b)
  const roastDate = '2026-12-01'
  expect(await ok(path, { ...v1, roastDate }, 'PATCH')).toEqual({ ...b, version: 2, roastDate })
  expect(await ok(path, { expectedVersion: 2, roastDate: null }, 'PATCH')).toEqual({ ...b, version: 3 })
  await failure(await send(path, { expectedVersion: 3, roastDate: '2026-02-30' }, 'PATCH'), 422,
    'validation_failed', { issues: [{ field: 'roastDate', code: 'invalid_date' }] })
  expect(await ok(path)).toEqual({ ...b, version: 3 })
  const next = await ok('bags', { ...selection(b.coffeeId), openedDate: '2026-12-01' })
  expect((await ok('coffees/' + b.coffeeId)).bags).toEqual([next, { ...b, version: 3 }])
  expect((await ok('coffees'))[0].openBagCount).toBe(2)
})

test('AC3 AC15 archives persist across connections and never change shots or cascade', async () => {
  const { db, ok, send, cookie } = await fixture()
  seed(db)
  const history = snapshot(db)[3]
  const b = 'bags/' + bag.id
  const c = 'coffees/' + coffee.id
  const g = 'grinders/' + grinder.id
  for (const path of [c, b, g]) {
    const list = path.split('/')[0]!
    const archived = await ok(path + '/archive', v1, 'POST')
    expect(archived).toMatchObject({ version: 2, archivedAt: createdAt })
    expect(await ok(path + '/archive', { expectedVersion: 2 }, 'POST')).toEqual(archived)
    await failure(await send(path + '/archive', v1), 409, 'stale_version', { currentVersion: 2 })
    const reboot = second(db)
    expect(await (await reboot.request('/api/' + path, cookie)).json()).toMatchObject(archived)
    expect(await ok(list)).toHaveLength(1)
    expect(await ok(list + '?active=1')).toEqual([])
    if (path === c) {
      expect((await ok(b)).archivedAt).toBeNull()
      expect(await ok('bags?active=1')).toEqual([])
    }
  }
  expect(snapshot(db)[3]).toEqual(history)
  for (const path of [b, c, g]) {
    expect(await ok(path + '/unarchive', { expectedVersion: 2 }, 'POST')).toMatchObject({ archivedAt: null, version: 3 })
    expect(await ok('bags?active=1')).toHaveLength(path === b ? 0 : 1)
    if (path !== b) expect(await ok(path.split('/')[0] + '?active=1')).toHaveLength(1)
  }
})

test('AC4 used records survive delete byte for byte, unused records can be removed', async () => {
  const { db, ok, send } = await fixture()
  seed(db)
  const secondPerson = id()
  db.insert(tables.people).values({ ...person, id: secondPerson, creationKey: id() }).run()
  db.insert(tables.shots).values({ ...shot, id: id(), personId: secondPerson }).run()
  const dated = await ok('bags', { newCoffee: names, roastDate: '2026-11-25' })
  const c = 'coffees/' + dated.coffeeId
  const b = 'bags/' + dated.id
  for (const path of ['grinders/' + grinder.id, 'bags/' + bag.id, c, c]) {
    const before = snapshot(db)
    await failure(await send(path, v1, 'DELETE'), 409, 'in_use')
    expect(snapshot(db)).toEqual(before)
    if (path === c && !(await ok(b)).archivedAt) await ok(b + '/archive', v1, 'POST')
  }
  await ok(b, { expectedVersion: 2 }, 'DELETE', 204)
  await ok(c, v1, 'DELETE', 204)
  const g = 'grinders/' + (await ok('grinders', mill)).id
  await ok(g, v1, 'DELETE', 204)
  await failure(await send(g), 404, 'not_found')
  await failure(await send(g, v1, 'DELETE'), 404, 'not_found')
  await ok('bags/' + bag.id + '/archive', v1, 'POST')
  await failure(await send('bags/' + bag.id, v1, 'DELETE'), 409, 'stale_version', { currentVersion: 2 })
})

test('AC5 locked coffee and target recheck distinguish an absent target from a deleted bag', async () => {
  const { db, ok, send, request, signIn } = await fixture()
  seed(db)
  const b = await ok('bags', { newCoffee: names })
  const path = 'bags/' + bag.id
  expect((await ok(path)).hasShots).toBe(true)
  expect((await ok('grinders/' + grinder.id)).hasShots).toBe(true)
  expect(b.hasShots).toBe(false)
  const before = snapshot(db)
  await failure(await send(path, { ...v1, ...selection(b.coffeeId) }, 'PATCH'), 422, 'bag_has_shots')
  expect(snapshot(db)).toEqual(before)
  await ok(path, { ...v1, openedDate: '2026-12-02' }, 'PATCH')
  const same = selection(coffee.id, { roaster: coffee.roaster, name: coffee.name })
  expect(await ok(path, { expectedVersion: 2, ...same }, 'PATCH')).toMatchObject({ version: 3 })
  expect((await send(path, same, 'PATCH')).status).toBe(422)
  const other = await signIn(otherHousehold(db))
  const foreign = await (await request('/api/bags', other, { newCoffee: names }, key())).json()
  const free = 'bags/' + b.id
  const move = (to: object) => send(free, { ...v1, ...to }, 'PATCH')
  for (const coffeeId of [id(), foreign.coffeeId]) {
    await failure(await move(selection(coffeeId)), 422, 'coffee_gone', { coffeeId })
    expect(await ok(free)).toEqual(b)
  }
  await ok('coffees/' + coffee.id + '/archive', v1, 'POST')
  await failure(await move(selection(coffee.id)), 409, 'coffee_changed', { coffeeId: coffee.id })
  await failure(await move(same), 422, 'coffee_archived', { coffeeId: coffee.id })
  expect(await ok(free)).toEqual(b)
  await ok('coffees/' + coffee.id + '/unarchive', { expectedVersion: 2 }, 'POST')
  const moved = await move(selection(coffee.id, { name: 'BLÓOM', roaster: 'hills' }))
  expect(moved.status).toBe(200)
  expect(await moved.json()).toMatchObject({ version: 2, coffeeId: coffee.id })
  await ok('coffees/' + b.coffeeId, v1, 'DELETE', 204)
  await failure(await send(free, { expectedVersion: 2, ...selection(b.coffeeId) }, 'PATCH'), 422,
    'coffee_gone', { coffeeId: b.coffeeId })
  await ok(free, { expectedVersion: 2 }, 'DELETE', 204)
  await failure(await move(selection(b.coffeeId)), 404, 'not_found')
})

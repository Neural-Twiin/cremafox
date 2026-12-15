import { expect, test } from 'vitest'
import { NotFoundError, NotInTransactionError, StaleVersionError, updateVersioned } from '../src/persistence/versioned-update'
import { toResponse } from '../src/http/errors'
import { coffees, households } from '../src/persistence/schema'
import { createSetupDb, logicalDump, seed } from './fixtures/db'
import * as f from './fixtures/entities'

const now = '2026-12-15T00:00:00.000Z'
const householdId = f.household.id
const args = { householdId, expectedVersion: 1, now }
const edits = { grinder: { name: 'Edit' }, coffee: { name: 'Edit' }, bag: { openedDate: '2026-12-15' } }
test.each(['grinder','coffee','bag'] as const)('AC23 %s scoped compare-and-increment', entity => {
  const db = createSetupDb()
  seed(db)
  const row = f[entity]
  const changes = edits[entity]
  const update = (expectedVersion: number, owner = householdId, id = row.id) =>
    db.transaction(tx => updateVersioned(tx, entity, { id, changes, expectedVersion, householdId: owner, now }), { behavior: 'immediate' })
  expect(update(1)).toEqual({ ...row, ...changes, version: 2, updatedAt: now })
  const after = logicalDump(db.$client)
  expect(() => update(1)).toThrowError(expect.objectContaining({ currentVersion: 2 }))
  expect(() => update(2, f.id())).toThrow(NotFoundError)
  expect(() => update(2, householdId, f.id())).toThrow(NotFoundError)
  expect(() => db.transaction(tx => {
    updateVersioned(tx, entity, { ...args, id: row.id, expectedVersion: 2, changes })
    throw new Error('abort')
  }, { behavior: 'immediate' })).toThrow('abort')
  expect(logicalDump(db.$client)).toEqual(after)
  expect(update(2).version).toBe(3)
})

test('AC23 bag checks destination household', () => {
  const db = createSetupDb()
  seed(db)
  const other = f.id(), foreign = f.id(), local = f.id()
  db.insert(households).values({ ...f.household, id: other }).run()
  db.insert(coffees).values([{ ...f.coffee, id: foreign, householdId: other }, { ...f.coffee, id: local }]).run()
  const change = (coffeeId: string) => db.transaction(tx =>
    updateVersioned(tx, 'bag', { ...args, id: f.bag.id, changes: { coffeeId } }), { behavior: 'immediate' })
  const before = logicalDump(db.$client)
  expect(() => change(foreign)).toThrow(NotFoundError)
  expect(logicalDump(db.$client)).toEqual(before)
  expect(change(local)).toMatchObject({ coffeeId: local, householdId, version: 2 })
})

test('AC23 transaction required, invalid versions and keys, stale error shape', async () => {
  const db = createSetupDb()
  seed(db)
  const before = logicalDump(db.$client)
  const coffee = { ...args, id: f.coffee.id, changes: edits.coffee }
  expect(() => updateVersioned(db, 'coffee', coffee)).toThrow(NotInTransactionError)
  db.transaction(tx => {
    for (const version of [0,-1,1.5,'1']) {
      expect(() => updateVersioned(tx, 'coffee', { ...coffee, expectedVersion: version as number })).toThrow(RangeError)
    }
    for (const key of ['id','version','createdAt','householdId','coffeeId']) {
      expect(() => updateVersioned(tx, 'coffee', { ...coffee, changes: { ...edits.coffee, [key]: 'x' } })).toThrow(TypeError)
    }
    expect(() => updateVersioned(tx, 'coffee', { ...coffee, changes: {} })).toThrow(TypeError)
    // @ts-expect-error coffeeId is not editable on coffee
    expect(() => updateVersioned(tx, 'coffee', { ...coffee, changes: { coffeeId: 'x' } })).toThrow(TypeError)
    // @ts-expect-error finerIs is not editable on bags
    expect(() => updateVersioned(tx, 'bag', { ...args, id: f.bag.id, changes: { finerIs: 'lower' } })).toThrow(TypeError)
  }, { behavior: 'immediate' })
  expect(logicalDump(db.$client)).toEqual(before)
  const response = toResponse(new StaleVersionError(2))
  expect(response.status).toBe(409)
  expect(await response.json()).toEqual({ error: {
    code: 'stale_version', messageKey: 'error.stale_version', details: { currentVersion: 2 },
  } })
})

import { expect, test } from 'vitest'
import { eq } from 'drizzle-orm'
import { getTableConfig } from 'drizzle-orm/sqlite-core'
import { validateBag, validateCoffee, validateGrinder, validateHousehold, validatePerson,
  validateRating, validateShotRecipe } from '@crema/domain'
import * as t from '../src/persistence/schema'
import * as map from '../src/persistence/mappers'
import * as f from './fixtures/entities'
import { createSetupDb, seed, logicalDump } from './fixtures/db'

test('AC1 all domain entities round-trip, including nulls, decimals and history', () => {
  for (const validation of [
    validateHousehold(f.household), validatePerson(f.person), validateGrinder(f.grinder),
    validateGrinder(f.bounded), validateCoffee(f.coffee), validateBag(f.bag),
    validateShotRecipe(f.shot, f.grinder), validateRating(f.rating),
  ]) expect(validation.ok).toBe(true)

  const db = createSetupDb()
  seed(db)
  db.insert(t.grinders).values(f.bounded).run()
  db.insert(t.shots).values(f.second).run()
  db.insert(t.suggestions).values({ ...f.keep, id: f.id() }).run()
  db.insert(t.favourites).values(f.replaced).run()
  expect(db.select().from(t.households).all().map(map.household)).toEqual([f.household])
  expect(db.select().from(t.logins).all().map(map.login)).toEqual([f.login])
  expect(db.select().from(t.people).all().map(map.person)).toEqual([f.person])
  expect(db.select().from(t.grinders).all().map(map.grinder)).toEqual([f.grinder, f.bounded])
  expect(db.select().from(t.coffees).all().map(map.coffee)).toEqual([f.coffee])
  const [joined] = db.select({ bag: t.bags, owner: t.coffees.householdId }).from(t.bags)
    .innerJoin(t.coffees, eq(t.bags.coffeeId, t.coffees.id)).all()
  expect(map.bag(joined!.bag, joined!.owner)).toEqual(f.bag)
  expect(db.select().from(t.shots).all().map(map.shot)).toEqual([f.shot, f.second])
  expect(db.select().from(t.ratings).all().map(map.rating)).toEqual([f.rating])
  const suggestions = db.select().from(t.suggestions).all()
  expect(suggestions[1]).toMatchObject({ from: null, to: null, variable: null })
  expect(suggestions.map(map.suggestion)).toEqual([f.adjust, f.keep])
  expect(db.select().from(t.favourites).all().map(map.favourite)).toEqual([f.favourite, f.replaced])
})

test('AC2 constraints reject invalid rows without changing data', () => {
  const db = createSetupDb()
  seed(db)
  db.insert(t.shots).values(f.second).run()
  const before = logicalDump(db.$client)
  const insert = (table: keyof typeof t, row: object) =>
    () => db.insert(t[table]).values({ ...row, id: f.id() }).run()
  for (const reject of [
    insert('ratings', f.rating), insert('suggestions', f.adjust),
    insert('suggestions', { ...f.keep, variable: 'yield' }),
    insert('suggestions', { ...f.adjust, shotId: f.second.id, to: null }),
    insert('suggestions', { ...f.adjust, shotId: f.second.id, variable: null }),
    insert('favourites', f.favourite), insert('shots', { ...f.shot, bagId: f.id() }),
    insert('grinders', { ...f.grinder, finerIs: 'up' }),
    insert('people', { ...f.person, language: 'de', creationKey: f.id() }),
    insert('logins', { ...f.login, username: 'other' }),
    insert('grinders', { ...f.grinder, householdId: f.id() }),
    insert('coffees', { ...f.coffee, householdId: f.id() }),
    () => db.delete(t.coffees).run(),
  ]) {
    expect(reject).toThrowError(expect.objectContaining({ cause: expect.objectContaining({ code: expect.stringMatching(/^SQLITE_CONSTRAINT/) }) }))
    expect(logicalDump(db.$client)).toEqual(before)
  }
})

test('AC3 SQL and Drizzle agree on every table, column, key and unique index', () => {
  const db = createSetupDb().$client
  const tables = Object.values(t).map(table => getTableConfig(table))
  expect(db.prepare("SELECT name FROM sqlite_schema WHERE type='table' ORDER BY name").pluck().all())
    .toEqual(tables.map(t => t.name).sort())
  const uniques: Record<string, string[]> = {
    shots: ['person_id,creation_key','seq'],
    logins: ['household_id','username'], people: ['household_id,creation_key'],
    suggestions: ['shot_id'], ratings: ['shot_id'], favourites: ['person_id,coffee_id'],
  }
  for (const table of tables) {
    const columns = db.prepare('SELECT name, "notnull", pk FROM pragma_table_info(?) ORDER BY name').all(table.name)
    const composite = table.primaryKeys.flatMap(key => key.columns.map(column => column.name))
    expect(columns).toEqual(table.columns.map(c => ({
      name: c.name, notnull: Number(c.notNull), pk: c.primary ? 1 : composite.indexOf(c.name) + 1,
    })).sort((a,b) => a.name.localeCompare(b.name)))
    const indexes = db.prepare('SELECT name, partial FROM pragma_index_list(?) WHERE "unique" AND origin <> \'pk\'')
      .all(table.name) as { name: string, partial: number }[]
    expect(indexes.map(i => {
      expect(i.partial).toBe(Number(table.name === 'favourites'))
      return db.prepare('SELECT name FROM pragma_index_info(?) ORDER BY seqno').pluck().all(i.name).join(',')
    }).sort()).toEqual(uniques[table.name] ?? [])
  }
})

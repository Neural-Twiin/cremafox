import { and, eq, inArray, sql } from 'drizzle-orm'
import type { Coffee, CoffeeBag, Grinder } from '@crema/domain'
import { bags, coffees, grinders } from './schema'
import { type Db, inTransaction } from './open'
import * as map from './mappers'

export class StaleVersionError extends Error {
  constructor(readonly currentVersion: number) { super('stale_version') }
}
export class NotFoundError extends Error {}
export class NotInTransactionError extends Error {}

const editable = {
  grinder: ['name', 'stepSize', 'finerIs', 'minSetting', 'maxSetting', 'archivedAt'],
  coffee: ['roaster', 'name', 'origin', 'process', 'roastLevel', 'archivedAt'],
  bag: ['coffeeId', 'roastDate', 'openedDate', 'archivedAt'],
} as const
type EntityOf = { grinder: Grinder, coffee: Coffee, bag: CoffeeBag }
type Kind = keyof EntityOf
type EditableFields = {
  [K in Kind]: Pick<EntityOf[K], (typeof editable)[K][number] & keyof EntityOf[K]>
}
type Args<K extends Kind> = {
  id: string, householdId: string, expectedVersion: number, changes: Partial<EditableFields[K]>, now: string
}

type TxDb = Pick<Db, '_' | 'select' | 'update'>

export function updateVersioned<K extends Kind>(tx: TxDb, entity: K, args: Args<NoInfer<K>>): EntityOf[K]
export function updateVersioned(tx: TxDb, entity: Kind, args: Args<Kind>): EntityOf[Kind] {
  if (!inTransaction(tx)) throw new NotInTransactionError()
  const { id, householdId, expectedVersion, changes, now } = args
  if (!Number.isSafeInteger(expectedVersion) || expectedVersion <= 0) throw new RangeError('expectedVersion')
  const keys = Object.keys(changes)
  const allowed: readonly string[] = editable[entity]
  if (!keys.length || keys.some(key => !allowed.includes(key)) || Object.values(changes).some(value => value === undefined)) {
    throw new TypeError('changes')
  }
  const owned = eq(coffees.householdId, householdId)
  if ('coffeeId' in changes && (!changes.coffeeId || !tx.select({ id: coffees.id }).from(coffees)
    .where(and(eq(coffees.id, changes.coffeeId), owned)).get())) throw new NotFoundError()

  const table = { grinder: grinders, coffee: coffees, bag: bags }[entity]
  const scope = and(eq(table.id, id), 'householdId' in table ? eq(table.householdId, householdId)
    : inArray(table.coffeeId, tx.select({ id: coffees.id }).from(coffees).where(owned)))
  const result = tx.update(table).set({ ...changes, version: sql`${table.version} + 1`, updatedAt: now })
    .where(and(scope, eq(table.version, expectedVersion))).run()
  if (!result.changes) {
    const current = tx.select({ version: table.version }).from(table).where(scope).get()
    if (!current) throw new NotFoundError()
    throw new StaleVersionError(current.version)
  }
  if (entity === 'bag') return map.bag(tx.select().from(bags).where(scope).get()!, householdId)
  if (entity === 'grinder') return map.grinder(tx.select().from(grinders).where(scope).get()!)
  return map.coffee(tx.select().from(coffees).where(scope).get()!)
}

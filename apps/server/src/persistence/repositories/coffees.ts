import { and, eq, getTableColumns, isNull, sql } from 'drizzle-orm'
import { coffeeIdentityKey } from '@crema/domain'
import type { Db } from '../open'
import { bags, coffees } from '../schema'

const { householdId: owner, ...fields } = getTableColumns(coffees)

export function getCoffee(db: Db, householdId: string, id: string) {
  return db.select(fields).from(coffees).where(and(eq(owner, householdId), eq(coffees.id, id))).get()
}

export function listCoffees(db: Db, householdId: string, active = false) {
  return db.select({
    ...fields,
    openBagCount: sql<number>`(select count(*) from ${bags} where ${bags.coffeeId} = ${coffees.id}
      and ${bags.archivedAt} is null)`,
  }).from(coffees).where(and(eq(owner, householdId), active ? isNull(coffees.archivedAt) : undefined)).all()
}

export function duplicate(db: Db, householdId: string, identity: string, except?: string) {
  const { id, archivedAt, name, roaster } = coffees
  return db.select({ id, archivedAt, name, roaster }).from(coffees).where(eq(owner, householdId)).all()
    .find(row => row.id !== except && coffeeIdentityKey(row.roaster, row.name) === identity)
}

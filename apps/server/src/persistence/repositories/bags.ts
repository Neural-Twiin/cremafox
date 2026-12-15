import { and, desc, eq, getTableColumns, isNull, sql } from 'drizzle-orm'
import type { Db } from '../open'
import { bags, coffees, shots } from '../schema'

export function listBags(db: Db, householdId: string, active = false, id?: string, coffeeId?: string) {
  const { id: coffee, roaster, name, archivedAt, version } = coffees
  return db.select({
    ...getTableColumns(bags),
    coffee: { id: coffee, roaster, name, archivedAt, version },
    hasShots: sql`exists(select 1 from ${shots} where ${shots.bagId} = ${bags.id})`.mapWith(Boolean),
  }).from(bags).innerJoin(coffees, eq(coffee, bags.coffeeId))
    .where(and(eq(coffees.householdId, householdId),
      active ? and(isNull(archivedAt), isNull(bags.archivedAt)) : undefined,
      id ? eq(bags.id, id) : undefined, coffeeId ? eq(coffee, coffeeId) : undefined))
    .orderBy(desc(isNull(bags.archivedAt)), desc(bags.openedDate), desc(bags.createdAt), desc(bags.id)).all()
}

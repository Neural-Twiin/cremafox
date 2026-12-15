import { and, eq, getTableColumns, isNull, sql } from 'drizzle-orm'
import type { Db } from '../open'
import { grinders, shots } from '../schema'

export function listGrinders(db: Db, householdId: string, active = false, id?: string) {
  const { householdId: owner, ...fields } = getTableColumns(grinders)
  return db.select({
    ...fields,
    hasShots: sql`exists(select 1 from ${shots} where ${shots.grinderId} = ${grinders.id})`.mapWith(Boolean),
  }).from(grinders).where(and(eq(owner, householdId),
    active ? isNull(grinders.archivedAt) : undefined, id ? eq(grinders.id, id) : undefined))
    .orderBy(grinders.createdAt, grinders.id).all()
}

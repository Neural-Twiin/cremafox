import { and, eq } from 'drizzle-orm'
import type { Db } from '../open'
import { bags, coffees, grinders } from '../schema'
import { NotFoundError } from '../versioned-update'
import { ApiError } from '../../http/errors'
import { listGrinders } from './grinders'
import { listBags } from './bags'
import { getCoffee, listCoffees } from './coffees'

export const lists = { grinder: listGrinders, coffee: listCoffees, bag: listBags }
export type Kind = keyof typeof lists

export function find(db: Db, householdId: string, kind: Kind, id: string) {
  if (!/^[0-7][0-9A-HJKMNP-TV-Z]{25}$/.test(id)) return
  if (kind === 'coffee') return getCoffee(db, householdId, id)
  return lists[kind](db, householdId, false, id)[0]
}

export function get(db: Db, householdId: string, kind: Kind, id: string) {
  const row = find(db, householdId, kind, id)
  if (!row) throw new NotFoundError()
  return row
}

// The versioned, household-scoped read and this delete share the same write lock.
export function remove(db: Db, kind: Kind, row: ReturnType<typeof get>) {
  const used = 'hasShots' in row ? row.hasShots :
    db.select({ id: bags.id }).from(bags).where(eq(bags.coffeeId, row.id)).get()
  if (used) throw new ApiError('in_use')
  const table = { grinder: grinders, coffee: coffees, bag: bags }[kind]
  const result = db.delete(table).where(and(eq(table.id, row.id), eq(table.version, row.version))).run()
  if (!result.changes) throw new NotFoundError()
}

import { and, desc, eq, isNull } from 'drizzle-orm'
import type { Db } from '../open'
import { coffees, favourites, grinders, shots } from '../schema'

export function readFavourites(db: Db, personId: string, coffeeId?: string, includeHistory = false) {
  return db.select({ favourite: favourites, coffee: coffees, shot: shots, grinder: grinders })
    .from(favourites)
    .innerJoin(shots, and(eq(shots.id, favourites.shotId), eq(shots.personId, personId)))
    .innerJoin(coffees, eq(coffees.id, favourites.coffeeId))
    .innerJoin(grinders, eq(grinders.id, shots.grinderId))
    .where(and(eq(favourites.personId, personId), coffeeId ? eq(favourites.coffeeId, coffeeId) : undefined,
      includeHistory ? undefined : isNull(favourites.replacedAt)))
    .orderBy(desc(favourites.replacedAt), desc(favourites.activeFrom), desc(favourites.id)).all()
}

export type FavouriteEntry = ReturnType<typeof readFavourites>[number]

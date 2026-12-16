import { planPromotion } from '@crema/domain'
import { and, eq, isNull } from 'drizzle-orm'
import { monotonicFactory } from 'ulid'
import type { Session } from '../auth/session'
import { ApiError } from '../http/errors'
import type { Db } from '../persistence/open'
import { readFavourites } from '../persistence/repositories/favourites'
import { history } from '../persistence/repositories/shots'
import { favourites } from '../persistence/schema'
import { readBag } from '../shots/dto'
import { favouriteDetail } from './dto'

const newId = monotonicFactory()
export type FavouriteHooks = { afterFavouriteClose?: (db: Db, favouriteId: string) => void }

// Called under the route's immediate transaction on this same connection.
export function promoteFavourite(session: Session, personId: string, shotId: string,
  expectedFavouriteId: string | null, hooks: FavouriteHooks) {
  const { db } = session
  const entry = history(db, personId, { id: shotId })[0]
  if (!entry) throw new ApiError('not_found')
  if (!entry.rating) throw new ApiError('shot_not_rated')
  const { id, coffee } = readBag(session, entry.shot.bagId)
  const active = readFavourites(db, personId, coffee.id)[0]
  const current = active ? favouriteDetail(active) : null
  const at = new Date(session.now()).toISOString()
  const plan = planPromotion({ personId, shot: entry.shot, isRated: !!entry.rating, bag: { id, coffeeId: coffee.id },
    activeFavourite: active?.favourite ?? null, expectedFavouriteId, now: at })
  if (!plan.ok) {
    if (plan.code === 'bag_mismatch') throw Error('Favourite bag mismatch')
    if (plan.code === 'favourite_changed') throw new ApiError(plan.code, { current })
    throw new ApiError(plan.code === 'shot_not_owned' ? 'not_found' : plan.code)
  }
  if (!plan.create) return { changed: false, favourite: current!, replaced: null }
  if (plan.close) {
    const result = db.update(favourites).set({ replacedAt: at })
      .where(and(eq(favourites.id, plan.close.id), isNull(favourites.replacedAt))).run()
    if (result.changes !== 1) throw Error('Failed to close active favourite')
    hooks.afterFavouriteClose?.(db, plan.close.id)
  }
  db.insert(favourites).values({ ...plan.create, id: newId(), createdAt: at }).run()
  return { changed: true, favourite: favouriteDetail(readFavourites(db, personId, coffee.id)[0]!),
    replaced: current && { ...current, replacedAt: at } }
}

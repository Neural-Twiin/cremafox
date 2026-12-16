import type { CoffeeBag, Favourite, Shot } from './entities'
import { DomainInvariantError } from './errors'

type PromotionInput = {
  personId: string
  shot: Pick<Shot, 'id' | 'personId' | 'bagId'>
  isRated: boolean
  bag: Pick<CoffeeBag, 'id' | 'coffeeId'>
  activeFavourite: Pick<Favourite, 'id' | 'personId' | 'shotId' | 'coffeeId'> | null
  expectedFavouriteId: string | null
  now: string
}

type PromotionPlan =
  | { ok: false, code: 'shot_not_owned' | 'shot_not_rated' | 'bag_mismatch' | 'favourite_changed' }
  | {
    ok: true
    close: { id: string, replacedAt: string } | null
    create: Pick<Favourite, 'personId' | 'coffeeId' | 'shotId' | 'activeFrom'> | null
  }

export function planPromotion(input: PromotionInput): PromotionPlan {
  const { personId, shot, isRated, bag, activeFavourite, now } = input
  if (shot.personId !== personId) return { ok: false, code: 'shot_not_owned' }
  if (!isRated) return { ok: false, code: 'shot_not_rated' }
  if (shot.bagId !== bag.id) return { ok: false, code: 'bag_mismatch' }
  const { coffeeId } = bag
  if (activeFavourite) {
    if (activeFavourite.personId !== personId || activeFavourite.coffeeId !== coffeeId) {
      throw new DomainInvariantError('Active favourite does not match personId and coffeeId')
    }
    if (activeFavourite.shotId === shot.id) return { ok: true, close: null, create: null }
  }
  if ((activeFavourite?.id ?? null) !== input.expectedFavouriteId) {
    return { ok: false, code: 'favourite_changed' }
  }
  return {
    ok: true,
    close: activeFavourite ? { id: activeFavourite.id, replacedAt: now } : null,
    create: { personId, coffeeId, shotId: shot.id, activeFrom: now },
  }
}

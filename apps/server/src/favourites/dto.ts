import type { FavouriteEntry } from '../persistence/repositories/favourites'

export function favouriteDetail({ favourite, shot, grinder, coffee }: FavouriteEntry) {
  const { id, coffeeId, shotId, activeFrom, replacedAt } = favourite
  const { bagId, grinderId, grind, doseG, yieldG, timeS, createdAt } = shot
  return { id, coffeeId, shotId, activeFrom, replacedAt,
    shot: { id: shot.id, bagId, grinderId, grind, doseG, yieldG, timeS, createdAt },
    grinder: { id: grinder.id, name: grinder.name, stepSize: grinder.stepSize, archivedAt: grinder.archivedAt },
    coffee: { id: coffee.id, roaster: coffee.roaster, name: coffee.name, archivedAt: coffee.archivedAt } }
}

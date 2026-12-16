import type { Favourite, Grinder, Shot } from '../entities'
import { DomainInvariantError } from '../errors'
import { recheckPrefill } from '../prefill'

export function prefillSource<T, F>(newest: T | undefined, current: F | undefined) {
  if (newest) return { kind: 'sameBag', entry: newest } as const
  if (current) return { kind: 'favourite', entry: current } as const
  return { kind: 'empty' } as const
}

export function favouritePrefill({ favourite, shot, shotGrinder, bagCoffeeId, activeGrinders }: {
  favourite: Favourite, shot: Shot, shotGrinder: Grinder, bagCoffeeId: string, activeGrinders: { id: string }[]
}) {
  if (favourite.replacedAt !== null || favourite.shotId !== shot.id ||
      favourite.personId !== shot.personId || favourite.coffeeId !== bagCoffeeId) {
    throw new DomainInvariantError('Invalid favourite for this shot and coffee')
  }
  const { recipe, flags } = recheckPrefill(shot, shotGrinder)
  if (recipe.grinderId !== null && !activeGrinders.some(g => g.id === recipe.grinderId)) {
    throw new DomainInvariantError('Missing active grinder')
  }
  return { recipe, flags, changed: null }
}

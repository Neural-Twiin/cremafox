import { readFavourites } from '../persistence/repositories/favourites'
import { defaultGrinderId, favouritePrefill, prefillSource, sameBagPrefill } from '@crema/domain'
import type { Session } from '../auth/session'
import { history, latest } from '../persistence/repositories/shots'
import { listGrinders } from '../persistence/repositories/grinders'
import { readBag, suggestionDto } from './dto'

export function nextShot(session: Session, person: string, bagId: string) {
  const { db, householdId } = session
  const bag = readBag(session,bagId)
  const activeGrinders = listGrinders(db,householdId,true)
  const newest = history(db,person,{ bagId },1)[0]
  const source = prefillSource(newest, newest ? undefined : readFavourites(db,person,bag.coffee.id)[0])
  if (source.kind === 'favourite') {
    const { favourite, shot, grinder } = source.entry
    const { id, shotId, activeFrom } = favourite
    return { bag, activeGrinders, source: source.kind, favourite: { id, shotId, activeFrom },
      fromShot: { id: shot.id, createdAt: shot.createdAt }, suggestion: null,
      ...favouritePrefill({ favourite, shot, shotGrinder: grinder, bagCoffeeId: bag.coffee.id, activeGrinders }) }
  }
  if (source.kind === 'empty') {
    const grinderId = defaultGrinderId(activeGrinders.map(g => g.id),latest(db,person)?.grinderId ?? null)
    return { bag, activeGrinders, source: 'empty', favourite: null, suggestion: null, fromShot: null,
      recipe: { grinderId, grind: null, doseG: null, yieldG: null }, changed: null, flags: [] }
  }
  const { shot, suggestion, grinder } = source.entry
  return { bag, activeGrinders, favourite: null, fromShot: { id: shot.id, createdAt: shot.createdAt },
    suggestion: suggestionDto(suggestion), ...sameBagPrefill(shot,suggestion,grinder,activeGrinders) }
}

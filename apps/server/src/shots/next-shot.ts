import { defaultGrinderId, sameBagPrefill } from '@crema/domain'
import type { Session } from '../auth/session'
import { history, latest } from '../persistence/repositories/shots'
import { listGrinders } from '../persistence/repositories/grinders'
import { readBag, suggestionDto } from './dto'

export function nextShot(session: Session, person: string, bagId: string) {
  const { db, householdId } = session
  const bag = readBag(session,bagId)
  const activeGrinders = listGrinders(db,householdId,true)
  const entry = history(db,person,{ bagId },1)[0]
  if (!entry) {
    const grinderId = defaultGrinderId(activeGrinders.map(g => g.id),latest(db,person)?.grinderId ?? null)
    return { bag, activeGrinders, source: 'empty', suggestion: null, fromShot: null,
      recipe: { grinderId, grind: null, doseG: null, yieldG: null }, changed: null, flags: [] }
  }
  const { shot, suggestion, grinder } = entry
  return { bag, activeGrinders, fromShot: { id: shot.id, createdAt: shot.createdAt },
    suggestion: suggestionDto(suggestion), ...sameBagPrefill(shot,suggestion,grinder,activeGrinders) }
}

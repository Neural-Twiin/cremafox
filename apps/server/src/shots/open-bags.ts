import type { Session } from '../auth/session'
import { listBags } from '../persistence/repositories/bags'
import { history } from '../persistence/repositories/shots'

export function openBags({ db, householdId }: Session, person: string) {
  // listBags already orders by opened date then creation date. Keep that order on ties.
  return listBags(db,householdId,true).map(bag => {
    const entry = history(db,person,{ bagId: bag.id },1)[0]
    if (!entry) return { bag, lastShot: null }
    const { id, doseG, yieldG, timeS, createdAt } = entry.shot
    return { bag, lastShot: { id, doseG, yieldG, timeS, createdAt, rated: !!entry.rating } }
  }).sort((a,b) => (b.lastShot?.createdAt ?? '').localeCompare(a.lastShot?.createdAt ?? ''))
}

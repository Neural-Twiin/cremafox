import { favouriteDetail } from '../favourites/dto'
import { readFavourites } from '../persistence/repositories/favourites'
import type { Shot } from '@crema/domain'
import { ApiError } from '../http/errors'
import type { Session } from '../auth/session'
import { listBags } from '../persistence/repositories/bags'
import { history, latest } from '../persistence/repositories/shots'

export function shotDto({ id, bagId, grinderId, grind, doseG, yieldG, timeS, note, createdAt }: Shot) {
  return { id, bagId, grinderId, grind, doseG, yieldG, timeS, note, createdAt }
}

export function readBag({ db, householdId }: Session, bagId: string) {
  const row = listBags(db, householdId, false, bagId)[0]
  if (!row) throw new ApiError('not_found', { which: 'bag' })
  const { id, version, archivedAt, roastDate, openedDate, coffee } = row
  return { id, version, archivedAt, roastDate, openedDate, coffee, available: !archivedAt && !coffee.archivedAt }
}

type Entry = ReturnType<typeof history>[number]
export function suggestionDto(value: Entry['suggestion']) {
  if (!value) return null
  const { createdAt, kind, reasonKey } = value
  if (kind === 'keep') return { createdAt, kind, reasonKey, variable: null, from: null, to: null }
  return { createdAt, kind, reasonKey, variable: value.variable, from: value.from, to: value.to }
}

function detail({ shot, grinder, rating, suggestion }: Entry, bag: ReturnType<typeof readBag>, isNewestOnBag: boolean) {
  const { id, name, stepSize, finerIs, minSetting, maxSetting, archivedAt, version } = grinder
  return { ...shotDto(shot), bag, isNewestOnBag,
    grinder: { id, name, stepSize, finerIs, minSetting, maxSetting, archivedAt, version },
    rating: rating && { taste: rating.taste, strength: rating.strength, overall: rating.overall,
      createdAt: rating.createdAt, opId: rating.opId },
    suggestion: suggestionDto(suggestion) }
}

export function shotDetail(session: Session, person: string, id: string) {
  const entry = history(session.db,person,{ id })[0]
  if (!entry) throw new ApiError('not_found')
  const { bagId } = entry.shot
  const bag = readBag(session,bagId)
  const active = readFavourites(session.db,person,bag.coffee.id)[0]
  return { ...detail(entry,bag,latest(session.db,person,bagId)?.id === id),
    coffeeFavourite: active ? favouriteDetail(active) : null }
}

export function bagHistory(session: Session, person: string, bagId: string) {
  const bag = readBag(session,bagId)
  return history(session.db,person,{ bagId }).map((entry,i) => detail(entry,bag,i === 0))
}

import { checkNewShotEquipment, validateShotRecipe } from '@crema/domain'
import { monotonicFactory } from 'ulid'
import type { Session } from '../auth/session'
import { ApiError } from '../http/errors'
import { insertShot, replay } from '../persistence/repositories/shots'
import { listGrinders } from '../persistence/repositories/grinders'
import { readBag, shotDto } from './dto'

const id = monotonicFactory()
export function recordShot(session: Session, personId: string, key: string, body: Record<string, unknown>) {
  const { db, householdId } = session
  const stored = replay(db,personId,key)
  if (stored) return { shot: shotDto(stored), status: 200 } as const
  const bag = readBag(session,body.bagId as string)
  const grinder = listGrinders(db,householdId,false,body.grinderId as string)[0]
  if (!grinder) throw new ApiError('not_found',{ which: 'grinder' })
  const archive = checkNewShotEquipment({ grinder, bag, coffee: bag.coffee })
  if (archive) throw new ApiError(archive.code, archive.which === 'bag'
    ? { which: 'bag', coffeeArchived: !!bag.coffee.archivedAt } : { which: 'grinder' })
  if (bag.version !== body.bagVersion) throw new ApiError('stale_version',{ currentVersion: bag.version })
  if (body.appliedFinerIs && body.appliedFinerIs !== grinder.finerIs)
    throw new ApiError('grinder_direction_changed',{ finerIs: grinder.finerIs })
  const recipe = validateShotRecipe(body,grinder)
  if (!recipe.ok) throw new ApiError('validation_failed',{ issues: recipe.issues })
  const shot = { ...recipe.value, id: id(), personId, bagId: bag.id, grinderId: grinder.id,
    createdAt: new Date(session.now()).toISOString() }
  insertShot(db,shot,key)
  return { shot: shotDto(shot), status: 201 } as const
}

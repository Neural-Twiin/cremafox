import { suggestNext, type Rating } from '@crema/domain'
import type { Session } from '../auth/session'
import { ApiError } from '../http/errors'
import type { Db } from '../persistence/open'
import { getPerson } from '../persistence/repositories/people'
import { saveRating, saveSuggestion } from '../persistence/repositories/ratings'
import { shotDetail } from './dto'

export type RatingHooks = { afterRatingWrite?: (db: Db, shotId: string) => void }
export function rateShot(session: Session, person: string, shotId: string, opId: string, expectedOpId: unknown,
  answers: Pick<Rating,'taste' | 'strength' | 'overall'>, hooks: RatingHooks) {
  const { db, householdId } = session
  const shot = shotDetail(session,person,shotId)
  const current = shot.rating?.opId ?? null
  if (current === opId) return shot
  if (current !== expectedOpId) throw new ApiError('rating_changed')
  const targets = getPerson(db,householdId,person)
  const createdAt = new Date(session.now()).toISOString()
  const rating = { ...answers, createdAt, shotId }
  const decision = suggestNext({ shot, rating, targets, grinder: shot.grinder, bag: shot.bag, coffee: shot.bag.coffee })
  if (!decision) throw Error('No suggestion for rating')
  saveRating(db,rating,opId)
  hooks.afterRatingWrite?.(db,shotId)
  saveSuggestion(db,shotId,createdAt,decision)
  return shotDetail(session,person,shotId)
}

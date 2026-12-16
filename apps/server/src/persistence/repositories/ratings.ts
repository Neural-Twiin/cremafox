import type { Rating, SuggestionDecision } from '@crema/domain'
import { monotonicFactory } from 'ulid'
import type { Db } from '../open'
import { ratings, suggestions } from '../schema'

const id = monotonicFactory()

export function saveRating(db: Db, rating: Rating, opId: string) {
  const set = { ...rating, opId }
  db.insert(ratings).values({ ...set, id: id() }).onConflictDoUpdate({ target: ratings.shotId, set }).run()
}

export function saveSuggestion(db: Db, shotId: string, createdAt: string, decision: SuggestionDecision) {
  const set = { shotId, createdAt, variable: null, from: null, to: null, ...decision }
  db.insert(suggestions).values({ ...set, id: id() }).onConflictDoUpdate({ target: suggestions.shotId, set }).run()
}

import { and, desc, eq, sql } from 'drizzle-orm'
import type { Shot } from '@crema/domain'
import type { Db } from '../open'
import { grinders, ratings, shots, suggestions } from '../schema'
import * as map from '../mappers'

const newest = [desc(shots.createdAt), desc(shots.seq)]
function checked(row: typeof shots.$inferSelect) {
  if (row.seq === null) throw Error('Missing shot sequence')
  return map.shot(row)
}

export function replay(db: Db, personId: string, key: string) {
  const row = db.select().from(shots).where(and(eq(shots.personId,personId),eq(shots.creationKey,key))).get()
  return row && checked(row)
}

export function insertShot(db: Db, shot: Shot, creationKey: string) {
  db.insert(shots).values({ ...shot, creationKey,
    seq: sql`(SELECT coalesce(max(seq),0)+1 FROM shots)` }).run()
}

export function latest(db: Db, personId: string, bagId?: string) {
  const row = db.select().from(shots).where(and(eq(shots.personId,personId),
    bagId ? eq(shots.bagId,bagId) : undefined)).orderBy(...newest).get()
  return row && checked(row)
}

export function history(db: Db, personId: string, filter: { id?: string, bagId?: string }, limit = -1) {
  return db.select({ shot: shots, grinder: grinders, rating: ratings, suggestion: suggestions }).from(shots)
    .innerJoin(grinders,eq(grinders.id,shots.grinderId))
    .leftJoin(ratings,eq(ratings.shotId,shots.id))
    .leftJoin(suggestions,eq(suggestions.shotId,shots.id))
    .where(and(eq(shots.personId,personId),filter.id ? eq(shots.id,filter.id) : undefined,
      filter.bagId ? eq(shots.bagId,filter.bagId) : undefined))
    .orderBy(...newest).limit(limit).all().map(({ shot, grinder, rating, suggestion }) => {
      if (!!rating !== !!suggestion || rating?.opId === null) throw Error('Incomplete rating')
      return { shot: checked(shot), grinder, rating: rating && { ...map.rating(rating), opId: rating.opId! },
        suggestion: suggestion && map.suggestion(suggestion) }
    })
}

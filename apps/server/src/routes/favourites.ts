import type { Context, Hono } from 'hono'
import { requireActivePerson, type Env } from '../auth/session'
import { favouriteDetail } from '../favourites/dto'
import { promoteFavourite, type FavouriteHooks } from '../favourites/promote-favourite'
import { ApiError } from '../http/errors'
import { getCoffee } from '../persistence/repositories/coffees'
import { readFavourites } from '../persistence/repositories/favourites'
import { reject } from './equipment-precedence'

const ulid = (id: unknown): id is string => typeof id === 'string' && /^[0-7][0-9A-HJKMNP-TV-Z]{25}$/.test(id)

function filter(c: Context<Env>) {
  const ids = c.req.queries('coffeeId')
  if (ids && (ids.length !== 1 || !ulid(ids[0]))) reject('coffeeId')
  return ids?.[0]
}

export function favouriteRoutes(app: Hono<Env>, hooks: FavouriteHooks & { beforeWrite?: () => void }) {
  app.get('/api/favourites', c => {
    const { db } = c.get('session')
    return c.json(db.transaction(() => readFavourites(db, requireActivePerson(c), filter(c)).map(favouriteDetail)))
  })
  app.get('/api/favourites/history', c => {
    const { db, householdId } = c.get('session')
    return c.json(db.transaction(() => {
      const person = requireActivePerson(c)
      const coffee = filter(c)
      if (!coffee) reject('coffeeId', 'required')
      if (!getCoffee(db, householdId, coffee)) throw new ApiError('not_found')
      const rows = readFavourites(db, person, coffee, true).map(favouriteDetail)
      return { active: rows.find(row => !row.replacedAt) ?? null, earlier: rows.filter(row => row.replacedAt) }
    }))
  })
  app.put('/api/shots/:id/favourite', c => {
    if (!ulid(c.req.header('X-Crema-Person'))) throw new ApiError('person_required')
    const id = c.req.param('id')
    if (!ulid(id)) throw new ApiError('not_found')
    const body = c.get('body')
    for (const field of Object.keys(body)) if (field !== 'expectedFavouriteId') reject(field, 'unknown_field')
    const expected = body.expectedFavouriteId
    if (expected === undefined) reject('expectedFavouriteId', 'required')
    if (expected !== null && !ulid(expected)) reject('expectedFavouriteId')
    const session = c.get('session')
    hooks.beforeWrite?.()
    return c.json(session.db.transaction(() =>
      promoteFavourite(session, requireActivePerson(c), id, expected, hooks), { behavior: 'immediate' }))
  })
}

import type { Context, Hono } from 'hono'
import { validateRating } from '@crema/domain'
import { type Env, type Session, requireActivePerson } from '../auth/session'
import { ApiError } from '../http/errors'
import { bagHistory, shotDetail } from '../shots/dto'
import { nextShot } from '../shots/next-shot'
import { openBags } from '../shots/open-bags'
import { rateShot, type RatingHooks } from '../shots/rate-shot'
import { recordShot } from '../shots/record-shot'
import { reject } from './equipment-precedence'

const ulid = (id: unknown) => typeof id === 'string' && /^[0-7][0-9A-HJKMNP-TV-Z]{25}$/.test(id)
const validKey = (key: unknown): key is string => typeof key === 'string' && /^[A-Za-z0-9_-]{8,64}$/.test(key)
const number = (v: unknown) => typeof v === 'number' && Number.isFinite(v)
const shotShape = {
  bagId: ulid, grinderId: ulid, bagVersion: (v: unknown) => Number.isSafeInteger(v) && Number(v) > 0,
  grind: number, doseG: number, yieldG: number, timeS: number,
  note: (v: unknown) => v === null || typeof v === 'string',
  appliedFinerIs: (v: unknown) => v === 'higher' || v === 'lower',
}
const ratingShape = { taste: Number.isInteger, strength: Number.isInteger, overall: Number.isInteger,
  expectedOpId: (v: unknown) => v === null || validKey(v) }

function submission(c: Context<Env>, shape: Record<string,(v: unknown) => boolean>) {
  if (!ulid(c.req.header('X-Crema-Person'))) throw new ApiError('person_required')
  const key = c.req.header('Idempotency-Key')
  if (!validKey(key)) throw new ApiError('idempotency_key_required')
  const body = c.get('body')
  for (const field of Object.keys(body)) if (!Object.hasOwn(shape,field)) reject(field,'unknown_field')
  for (const [field,check] of Object.entries(shape)) {
    if (!Object.hasOwn(body,field)) {
      if (field === 'note' || field === 'appliedFinerIs') continue
      reject(field,'required')
    }
    if (!check(body[field])) reject(field)
  }
  return { key, body }
}

function bagId(c: Context<Env>) {
  const ids = c.req.queries('bagId')
  if (!ids || ids.length !== 1 || !ulid(ids[0])) reject('bagId')
  return ids[0]!
}
function shotId(c: Context<Env>) {
  const id = c.req.param('id')!
  if (!ulid(id)) throw new ApiError('not_found')
  return id
}

export function shotRoutes(app: Hono<Env>, hooks: RatingHooks & { beforeWrite?: () => void }) {
  function personal<T>(c: Context<Env>, action: (session: Session, person: string) => T, write = false) {
    const session = c.get('session')
    if (write) hooks.beforeWrite?.()
    return session.db.transaction(() => ({ result: action(session,requireActivePerson(c)) }),
      { behavior: write ? 'immediate' : 'deferred' }).result
  }
  app.get('/api/open-bags', c => c.json(personal(c,openBags)))
  app.get('/api/next-shot', c => c.json(personal(c,(s,p) => nextShot(s,p,bagId(c)))))
  app.get('/api/shots', c => c.json(personal(c,(s,p) => bagHistory(s,p,bagId(c)))))
  app.get('/api/shots/:id', c => c.json(personal(c,(s,p) => shotDetail(s,p,shotId(c)))))
  app.post('/api/shots', c => {
    const { key, body } = submission(c,shotShape)
    const { shot, status } = personal(c,(s,p) => recordShot(s,p,key,body),true)
    return c.json(shot,status)
  })
  app.put('/api/shots/:id/rating', c => {
    const { key, body } = submission(c,ratingShape)
    const result = validateRating(body)
    if (!result.ok) throw new ApiError('validation_failed',{ issues: result.issues })
    return c.json(personal(c,(s,p) => rateShot(s,p,shotId(c),key,body.expectedOpId,result.value,hooks),true))
  })
}

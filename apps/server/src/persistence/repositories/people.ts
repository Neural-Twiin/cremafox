import { and, eq } from 'drizzle-orm'
import { monotonicFactory } from 'ulid'
import { FIELD_RULES, validatePerson } from '@crema/domain'
import { ApiError, invalid } from '../../http/errors'
import { person } from '../mappers'
import type { Db } from '../open'
import { people } from '../schema'

const id = monotonicFactory()
const projection = { id: people.id, displayName: people.displayName, language: people.language }
const editable = ['displayName','language','targetRatio','targetTimeMinS','targetTimeMaxS']
const defaults = {
  targetRatio: FIELD_RULES.targetRatio.default, targetTimeMinS: FIELD_RULES.targetTimeMinS.default,
  targetTimeMaxS: FIELD_RULES.targetTimeMaxS.default,
}
const scope = (householdId: string, id: string) => and(eq(people.householdId, householdId), eq(people.id, id))
type Draft = Record<string, unknown>

function validate(draft: Draft, current: Draft) {
  for (const key of Object.keys(draft)) if (!editable.includes(key)) invalid(key)
  const result = validatePerson({ ...current, ...draft })
  if (!result.ok) throw new ApiError('validation_failed', { issues: result.issues })
  return result.value
}

export function list(db: Db, householdId: string) {
  return db.select(projection).from(people).where(eq(people.householdId, householdId))
    .orderBy(people.createdAt, people.id).all()
}

export function create(db: Db, householdId: string, draft: Draft, key: string | undefined, time: number) {
  if (!key || !/^[A-Za-z0-9_-]{8,64}$/.test(key)) throw new ApiError('idempotency_key_required')
  const find = () => db.select(projection).from(people)
    .where(and(eq(people.householdId, householdId), eq(people.creationKey, key))).get()
  const existing = find()
  if (existing) return { record: existing, created: false }
  const result = db.insert(people).values({
    ...validate(draft, defaults), householdId, creationKey: key, id: id(), createdAt: new Date(time).toISOString(),
  }).onConflictDoNothing({ target: [people.householdId, people.creationKey] }).run()
  return { record: find()!, created: result.changes === 1 }
}

export function getPerson(db: Db, householdId: string, id: string) {
  const row = db.select().from(people).where(scope(householdId, id)).get()
  if (!row) throw new ApiError('not_found')
  return person(row)
}

export function patch(db: Db, householdId: string, id: string, draft: Draft) {
  const changes = validate(draft, getPerson(db, householdId, id))
  return person(db.update(people).set(changes).where(scope(householdId, id)).returning().get()!)
}

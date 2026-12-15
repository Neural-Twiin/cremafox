import type { Context, Hono } from 'hono'
import { monotonicFactory } from 'ulid'
import { FIELD_RULES, coffeeIdentityKey, validateBag, validateCoffee, validateGrinder,
  type ValidationResult } from '@crema/domain'
import { requireLiveSession, type Env, type Session } from '../auth/session'
import { ApiError } from '../http/errors'
import { bags, coffees, grinders } from '../persistence/schema'
import { StaleVersionError, updateVersioned } from '../persistence/versioned-update'
import { get, lists, remove, type Kind } from '../persistence/repositories/equipment'
import { duplicate, getCoffee } from '../persistence/repositories/coffees'
import { listBags } from '../persistence/repositories/bags'
import { createOnce } from '../persistence/repositories/creation-keys'
import { checkShape, reject } from './equipment-precedence'

const nextId = monotonicFactory()
type Body = Record<string, unknown>
type Names = { roaster: string, name: string }
const identity = (coffee: Names) => coffeeIdentityKey(coffee.roaster, coffee.name)

function valid<T>(result: ValidationResult<T>) {
  if (!result.ok) throw new ApiError('validation_failed', { issues: result.issues })
  return result.value
}

function unique({ db, householdId }: Session, value: Names, except?: string) {
  const match = duplicate(db, householdId, identity(value), except)
  if (match) throw new ApiError('coffee_exists', { coffeeId: match.id, archived: !!match.archivedAt })
}

function target({ db, householdId }: Session, body: Body) {
  const coffeeId = body.coffeeId as string
  const coffee = getCoffee(db, householdId, coffeeId)
  if (!coffee) throw new ApiError('coffee_gone', { coffeeId })
  if (identity(coffee) !== identity(body.expectedCoffee as Names)) throw new ApiError('coffee_changed', { coffeeId })
  if (coffee.archivedAt) throw new ApiError('coffee_archived', { coffeeId })
  return coffeeId
}

function insert(session: Session, kind: 'bag' | 'grinder', body: Body, now: string) {
  checkShape(kind, body, 'create')
  const { db, householdId } = session
  const row = { id: nextId(), createdAt: now, updatedAt: now }
  if (kind === 'grinder') {
    const values = valid(validateGrinder({ stepSize: FIELD_RULES.stepSize.default, ...body }))
    db.insert(grinders).values({ ...row, householdId, ...values }).run()
  } else {
    const dates = valid(validateBag(body))
    let coffeeId
    if (body.newCoffee) {
      const values = valid(validateCoffee(body.newCoffee as Body))
      unique(session, values)
      coffeeId = nextId()
      db.insert(coffees).values({ ...row, id: coffeeId, householdId, ...values }).run()
    } else coffeeId = target(session, body)
    db.insert(bags).values({ ...row, coffeeId, ...dates }).run()
  }
  return row.id
}

function edit(session: Session, row: ReturnType<typeof get>, body: Body, now: string) {
  const { db, householdId } = session
  const args = { id: row.id, householdId, expectedVersion: row.version, now }
  if ('finerIs' in row) {
    const changes = valid(validateGrinder({ ...row, ...body }))
    updateVersioned(db, 'grinder', { ...args, changes })
  } else if ('roaster' in row) {
    const changes = valid(validateCoffee({ ...row, ...body }))
    unique(session, changes, row.id)
    updateVersioned(db, 'coffee', { ...args, changes })
  } else {
    const dates = valid(validateBag({ ...row, ...body }))
    const moving = 'coffeeId' in body && body.coffeeId !== row.coffeeId
    const coffeeId = moving ? target(session, body) : row.coffeeId
    if (moving && row.hasShots) throw new ApiError('bag_has_shots')
    updateVersioned(db, 'bag', { ...args, changes: { ...dates, coffeeId } })
  }
}

function mutate(c: Context<Env>, kind: Kind, action: 'edit' | 'archive' | 'unarchive' | 'delete') {
  const session = c.get('session')
  const { db, householdId } = session
  const body = c.get('body')
  checkShape(kind, body, action)
  const id = c.req.param('id')!
  const result = db.transaction(() => {
    requireLiveSession(session)
    const row = get(db, householdId, kind, id)
    if (row.version !== body.expectedVersion) throw new StaleVersionError(row.version)
    if (action === 'delete') return remove(db, kind, row)
    const now = new Date(session.now()).toISOString()
    if (action === 'edit') edit(session, row, body, now)
    else {
      if ((action === 'archive') === !!row.archivedAt) return row
      updateVersioned(db, kind, { id, householdId, expectedVersion: row.version,
        changes: { archivedAt: action === 'archive' ? now : null }, now })
    }
    return get(db, householdId, kind, id)
  }, { behavior: 'immediate' })
  return result ? c.json(result) : c.body(null, 204)
}

export function equipmentRoutes(app: Hono<Env>, beforeCreateTransaction?: () => Promise<void>) {
  for (const kind of ['grinder', 'coffee', 'bag'] as const) {
    const path = '/api/' + kind + 's'
    app.get(path, c => {
      const { db, householdId } = c.get('session')
      const active = c.req.queries('active')
      if (active && (active.length !== 1 || active[0] !== '1')) reject('active')
      return c.json(lists[kind](db, householdId, !!active))
    })
    app.get(path + '/:id', c => {
      const { db, householdId } = c.get('session')
      const id = c.req.param('id')!
      return c.json(db.transaction(() => {
        const row = get(db, householdId, kind, id)
        return kind === 'coffee' ? { ...row, bags: listBags(db, householdId, false, undefined, id) } : row
      }))
    })
    if (kind !== 'coffee') app.post(path, async c => {
      const session = c.get('session')
      const { record, created } = await createOnce(session, kind, c.req.header('Idempotency-Key'),
        now => insert(session, kind, c.get('body'), now), beforeCreateTransaction)
      return c.json(record, created ? 201 : 200)
    })
    app.patch(path + '/:id', c => mutate(c, kind, 'edit'))
    app.delete(path + '/:id', c => mutate(c, kind, 'delete'))
    for (const action of ['archive', 'unarchive'] as const) {
      app.post(path + '/:id/' + action, c => mutate(c, kind, action))
    }
  }
}

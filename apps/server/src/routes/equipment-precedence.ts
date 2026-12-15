import { ApiError } from '../http/errors'
import type { Kind } from '../persistence/repositories/equipment'

type Body = Record<string, unknown>
type Rule = 'number' | 'string' | 'number?' | 'string?' | 'object'
type Shape = Record<string, Rule>
const coffee: Shape = { roaster: 'string', name: 'string', origin: 'string?', process: 'string?', roastLevel: 'string?' }
const editable: Record<Kind, Shape> = {
  coffee,
  grinder: { name: 'string', finerIs: 'string', stepSize: 'number', minSetting: 'number?', maxSetting: 'number?' },
  bag: { coffeeId: 'string', roastDate: 'string?', openedDate: 'string?' },
}

export function reject(field: string, code: 'required' | 'unknown_field' | 'invalid_type' = 'invalid_type'): never {
  throw new ApiError('validation_failed', { issues: [{ field, code }] })
}

function check(body: Body, shape: Shape) {
  for (const [field, value] of Object.entries(body)) {
    if (!Object.hasOwn(shape, field)) reject(field, 'unknown_field')
    const rule = shape[field]!
    if (value === null && rule.endsWith('?')) continue
    if (value === null || Array.isArray(value) || typeof value !== rule.replace('?', '')) reject(field)
  }
}

export function checkShape(kind: Kind, body: Body, action: 'create' | 'edit' | 'archive' | 'unarchive' | 'delete') {
  const shape: Shape = {}
  if (action !== 'create') shape.expectedVersion = 'number'
  if (action === 'edit' || action === 'create') {
    Object.assign(shape, editable[kind])
    if (kind === 'bag') {
      if (action === 'create') shape.newCoffee = 'object'
      if ('coffeeId' in body) shape.expectedCoffee = 'object'
    }
  }
  check(body, shape)
  if (action !== 'create') {
    if (!('expectedVersion' in body)) reject('expectedVersion', 'required')
    if (!Number.isSafeInteger(body.expectedVersion) || Number(body.expectedVersion) < 1) reject('expectedVersion')
  }
  if (action === 'edit' && Object.keys(body).length === 1) reject('body', 'required')
  if ('newCoffee' in body) {
    if ('coffeeId' in body) reject('newCoffee', 'unknown_field')
    check(body.newCoffee as Body, coffee)
  } else if ('coffeeId' in body) {
    if (!body.expectedCoffee) reject('expectedCoffee', 'required')
    const names = body.expectedCoffee as Body
    check(names, { roaster: 'string', name: 'string' })
    for (const field of ['roaster', 'name']) if (!(field in names)) reject(field, 'required')
  } else if (action === 'create' && kind === 'bag') reject('coffeeId', 'required')
}

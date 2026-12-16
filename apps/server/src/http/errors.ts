import { NotFoundError, StaleVersionError } from '../persistence/versioned-update'

const statuses = {
  shot_not_rated: 422, favourite_changed: 409,
  archived_equipment: 422, rating_changed: 409, grinder_direction_changed: 409,
  in_use: 409, bag_has_shots: 422, coffee_exists: 409, coffee_archived: 422,
  coffee_gone: 422, coffee_changed: 409, created_then_deleted: 410, idempotency_key_retired: 409,
  unauthenticated: 401, invalid_credentials: 401, not_set_up: 503, too_many_attempts: 429,
  invalid_json: 400, unsupported_media_type: 415, payload_too_large: 413, validation_failed: 422,
  idempotency_key_required: 400, person_required: 400, no_active_person: 409,
  person_mismatch: 409, selection_changed: 409, stale_version: 409, not_found: 404, internal: 500,
} as const

export class ApiError extends Error {
  constructor(readonly code: keyof typeof statuses, readonly details: object = {}) { super(code) }
}

export function invalid(field: string): never {
  throw new ApiError('validation_failed', { issues: [{ field, code: 'invalid' }] })
}

export function toResponse(error: Error) {
  const { code, details } = error instanceof ApiError ? error
    : error instanceof NotFoundError ? new ApiError('not_found')
    : error instanceof StaleVersionError ? new ApiError('stale_version', { currentVersion: error.currentVersion })
    : new ApiError('internal')
  const messageKey = code === 'rating_changed' ? 'rate.changedMeanwhile'
    : code === 'grinder_direction_changed' ? 'shot.directionChangedOnForm' : 'error.' + code
  return Response.json({ error: { code, messageKey, details } }, { status: statuses[code] })
}

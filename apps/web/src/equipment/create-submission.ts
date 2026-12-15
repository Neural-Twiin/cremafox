import { newCreationKey as createKey } from '../session/creation-key'
import { ApiError } from '../api/client'
import type { Item } from '../api/equipment'

export { createKey }
// shortcut: create key is per form instance; a reload after an uncertain create can duplicate, persist it if that shows up in use
export const editing = () => ({ phase: 'editing' as const, key: createKey() })
type Pending = { key: string, snapshot: object, phase: 'sending' | 'unconfirmed' | 'retrying' }
export type Submission = ReturnType<typeof editing> | Pending | { phase: 'saved', record: Item }

export function submit(state: Submission, body: object): Pending {
  if (state.phase === 'unconfirmed') return { ...state, phase: 'retrying' }
  if (state.phase !== 'editing') throw new Error('Already submitted')
  return { phase: 'sending', key: state.key, snapshot: structuredClone(body) }
}

export function answer(pending: Pending, result: Item | Error): Submission {
  if (!(result instanceof Error)) return { phase: 'saved', record: result }
  if (result instanceof ApiError && (
    result.status === 422 ||
    (result.status === 401 && pending.phase === 'sending') ||
    (result.status === 409 && (pending.phase === 'retrying' ||
      ['coffee_changed', 'coffee_exists', 'idempotency_key_retired'].includes(result.code))) ||
    (result.status === 410 && result.code === 'created_then_deleted')
  )) return editing()
  return { ...pending, phase: 'unconfirmed' }
}

import { expect, test } from 'vitest'
import { ApiError, NetworkError } from '../src/api/client'
import type { Item } from '../src/api/equipment'
import { answer, editing, submit } from '../src/equipment/create-submission'

for (const phase of ['sending','retrying']) {
  const draft = { newCoffee: { name: 'Coffee' } }
  const initial = submit(editing(), draft)
  const pending = phase === 'sending' ? initial : submit(answer(initial, new NetworkError()), {})
  test.each([200, 201])('AC8a ' + phase + ' success %i', status => {
    const record = { id: String(status) } as Item
    expect(answer(pending, record)).toEqual({ phase: 'saved', record })
  })
  for (const [status, code] of [[401,'unauthenticated'],[409,'coffee_exists'],[409,'coffee_changed'],
    [409,'idempotency_key_retired'],[410,'created_then_deleted'],[422,'validation_failed'],
    [422,'coffee_archived'],[422,'coffee_gone']] as const) {
    test('AC8a ' + phase + ' ' + code, () => {
      const next = answer(pending, new ApiError(status, code))
      const frozen = phase === 'retrying' && status === 401
      expect(next.phase).toBe(frozen ? 'unconfirmed' : 'editing')
      expect(submit(next, draft).key === initial.key).toBe(frozen)
    })
  }
  test.each([400,404,500,503,'network','timeout'])('AC8a ' + phase + ' unknown %s preserves key and snapshot', status => {
    const next = answer(pending, typeof status === 'number' ? new ApiError(status, 'other') : new NetworkError(status))
    expect(next.phase).toBe('unconfirmed')
    const retry = submit(next, { different: true })
    expect(retry).toEqual({ phase: 'retrying', key: initial.key, snapshot: draft })
    expect(retry.snapshot).toBe(initial.snapshot)
  })
}

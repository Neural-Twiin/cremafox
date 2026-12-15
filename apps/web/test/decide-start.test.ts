import { expect, test } from 'vitest'
import { decideStart } from '../src/session/decide-start'

const ok = <T,>(data: T) => ({ kind: 'ok' as const, data })
const failed = { kind: 'failed' } as const
const unauthorized = { kind: 'unauthorized' } as const
const session = { household: { name: 'Home' }, activePersonId: null, selectionRevision: 0 }
const profile = { id: 'A', displayName: 'Alex', language: 'fr' } as const
const inputs = { health: ok({ status: 'ok' } as const), session: ok(session),
  people: ok([profile]), rememberedPersonId: 'A' }
const active = ok({ ...session, activePersonId: 'A' })

test.each([
  [{ rememberedPersonId: 'gone' }, { kind: 'picker', clearRemembered: true }],
  [{ people: ok([]) }, { kind: 'first', clearRemembered: true }],
  [{}, { kind: 'select', target: profile }],
  [{ rememberedPersonId: null }, { kind: 'picker', clearRemembered: false }],
  [{ rememberedPersonId: null, people: ok([]) }, { kind: 'first', clearRemembered: false }],
  [{ session: active }, { kind: 'active', target: profile }],
  [{ health: ok({ status: 'setup_required' } as const) }, { kind: 'setup' }],
  [{ health: failed }, { kind: 'unreachable' }],
  [{ session: failed }, { kind: 'unreachable' }],
  [{ people: failed }, { kind: 'unreachable' }],
  [{ session: unauthorized }, { kind: 'signin' }],
  [{ people: unauthorized }, { kind: 'signin' }],
  [{ people: unauthorized, session: active }, { kind: 'signin' }],
] as const)('AC5.4 boot %j → %j', (changes, expected) => {
  const result = decideStart({ ...inputs, ...changes })
  expect(result).toMatchObject(expected)
  if (!('clearRemembered' in expected)) expect(result).not.toHaveProperty('clearRemembered')
})

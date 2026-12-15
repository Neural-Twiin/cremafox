import { expectTypeOf, test } from 'vitest'
import type { Suggestion, SuggestionDecision } from '../src/index'

test('only adjustments have a destination and only stored decisions have identity', () => {
  expectTypeOf<Extract<SuggestionDecision, { kind: 'keep' }>>().not.toHaveProperty('to')
  expectTypeOf<SuggestionDecision>().not.toHaveProperty('shotId')
  expectTypeOf<SuggestionDecision>().not.toHaveProperty('createdAt')
  expectTypeOf<Suggestion>().toMatchTypeOf<{ shotId: string, createdAt: string }>()
})

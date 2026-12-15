import type { SuggestInput, SuggestionDecision } from '../../src/index'

export const base = {
  shot: { grind: 12, doseG: 18, yieldG: 36, timeS: 27 },
  rating: { taste: 0, strength: 0, overall: 3 },
  grinder: { stepSize: 1, finerIs: 'lower', minSetting: null, maxSetting: null, archivedAt: null },
  targets: { targetRatio: 2, targetTimeMinS: 25, targetTimeMaxS: 30 },
  bag: { archivedAt: null },
  coffee: { archivedAt: null },
} satisfies SuggestInput

export const archived = { archivedAt: '2026-01-02' }
export const keep = (reasonKey: Extract<SuggestionDecision, { kind: 'keep' }>['reasonKey']) =>
  ({ kind: 'keep', reasonKey } as const)
export const adjust = (reasonKey: Extract<SuggestionDecision, { kind: 'adjust' }>['reasonKey'],
  variable: 'grind' | 'yield', from: number, to: number) =>
  ({ kind: 'adjust', reasonKey, variable, from, to } as const)

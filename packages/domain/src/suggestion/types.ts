import type { Equipment, Grinder, Person, Rating, StoredRecipe } from '../entities'

export const KEEP_REASONS = [
  'grinder_archived', 'bag_archived', 'grinder_out_of_range', 'dialled_in', 'balanced', 'limits_reached',
] as const
export const ADJUST_REASONS = [
  'ratio_off', 'sour_fast', 'bitter_slow', 'sour', 'bitter', 'weak', 'strong',
] as const

export type SuggestionDecision =
  | { kind: 'keep', reasonKey: typeof KEEP_REASONS[number] }
  | {
    kind: 'adjust'
    reasonKey: typeof ADJUST_REASONS[number]
    variable: 'grind' | 'yield'
    from: number
    to: number
  }

export type Suggestion = SuggestionDecision & { shotId: string, createdAt: string }

export type SuggestInput = Equipment & {
  shot: StoredRecipe
  rating: Pick<Rating, 'taste' | 'strength' | 'overall'> | null
  targets: Pick<Person, 'targetRatio' | 'targetTimeMinS' | 'targetTimeMaxS'>
  grinder: Pick<Grinder, 'stepSize' | 'finerIs' | 'minSetting' | 'maxSetting' | 'archivedAt'>
}

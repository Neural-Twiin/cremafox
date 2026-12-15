import type { RecipeCore } from '../entities'
import { DomainInvariantError } from '../errors'
import type { SuggestionDecision } from './types'

export function applySuggestion<T extends RecipeCore>(recipe: T, decision: SuggestionDecision): T {
  if (decision.kind === 'keep') return { ...recipe }
  const field = decision.variable === 'grind' ? 'grind' : 'yieldG'
  if (recipe[field] !== decision.from) throw new DomainInvariantError(`Suggestion does not match ${field}`)
  return { ...recipe, [field]: decision.to }
}

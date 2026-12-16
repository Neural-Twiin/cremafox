import type { Grinder, Shot } from '../entities'
import { DomainInvariantError } from '../errors'
import { recheckPrefill, type PrefillFlag } from '../prefill'
import { applySuggestion } from '../suggestion/apply'
import type { Suggestion } from '../suggestion/types'
import { grindDirectionChanged } from './grind'

export type ShotPrefillFlag = PrefillFlag | { kind: 'grind_direction_changed', from: number, to: number }

export function defaultGrinderId(ids: string[], last: string | null) {
  if (ids.length === 1) return ids[0]!
  return last && ids.includes(last) ? last : null
}

type Mill = Pick<Grinder, 'id' | 'name' | 'archivedAt' | 'minSetting' | 'maxSetting' | 'finerIs'>
export function sameBagPrefill(shot: Shot, suggestion: Suggestion | null, grinder: Mill, active: { id: string }[]) {
  if (suggestion && suggestion.shotId !== shot.id) throw new DomainInvariantError('Suggestion shotId mismatch')
  const applied = suggestion ? applySuggestion(shot, suggestion) : shot
  const reversed = suggestion?.kind === 'adjust' && grindDirectionChanged(suggestion, grinder)
  const { recipe, flags } = recheckPrefill(reversed ? shot : applied, grinder)
  if (recipe.grinderId !== null && !active.some(g => g.id === recipe.grinderId)) {
    throw new DomainInvariantError('Missing active grinder')
  }
  const warnings: ShotPrefillFlag[] = flags
  if (reversed && recipe.grinderId !== null) {
    warnings.unshift({ kind: 'grind_direction_changed', from: suggestion.from, to: suggestion.to })
  }
  const changed = suggestion?.kind === 'adjust' &&
    (suggestion.variable === 'yield' || (!reversed && recipe.grinderId !== null))
    ? { variable: suggestion.variable, from: suggestion.from } : null
  return { source: suggestion ? 'suggestion' : 'unrated', recipe, flags: warnings, changed } as const
}

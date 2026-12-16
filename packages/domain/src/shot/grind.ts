import type { Bounds, Grinder } from '../entities'
import { FIELD_RULES } from '../fields'
import { clamp, fromHundredths, toHundredths } from '../numbers'
import type { SuggestionDecision } from '../suggestion/types'

export function grindFractionDigits(step: number) {
  const units = toHundredths(step)
  return { min: units % 10 ? 2 : units % 100 ? 1 : 0, max: 2 }
}

export function stepGrind(grind: number, grinder: Bounds & Pick<Grinder, 'stepSize' | 'finerIs'>,
  direction: 'finer' | 'coarser') {
  if (!Number.isFinite(grind)) return null
  const min = toHundredths(grinder.minSetting ?? FIELD_RULES.grind.min)
  const max = toHundredths(grinder.maxSetting ?? FIELD_RULES.grind.max)
  const current = toHundredths(grind)
  const sign = (direction === 'finer') === (grinder.finerIs === 'higher') ? 1 : -1
  const next = current < min || current > max ? clamp(current, min, max)
    : clamp(current + sign * toHundredths(grinder.stepSize), min, max)
  return next === current ? null : fromHundredths(next)
}

export function grindDirectionChanged(s: SuggestionDecision, grinder: Pick<Grinder, 'finerIs'>) {
  if (s.kind !== 'adjust' || s.variable !== 'grind') return false
  const increase = (s.reasonKey === 'sour_fast') === (grinder.finerIs === 'higher')
  return increase !== (s.to > s.from)
}

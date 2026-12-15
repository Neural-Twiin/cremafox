import { assertStored } from '../errors'
import { FIELD_RULES } from '../fields'
import { clamp, fromHundredths, toHundredths } from '../numbers'
import {
  checkNewShotEquipment, checkSettings, checkStoredShot, checkTargets, outsideBounds, validateRating,
} from '../validation'
import type { SuggestInput, SuggestionDecision } from './types'

type Adjustment = Extract<SuggestionDecision, { kind: 'adjust' }>
type Candidate = Pick<Adjustment, 'variable' | 'reasonKey'> & { value: number, min: number, max: number }

export function suggestNext(input: SuggestInput): SuggestionDecision | null {
  const { shot, rating, targets, grinder } = input
  if (rating === null) return null
  assertStored(shot, checkStoredShot(shot))
  assertStored(rating, validateRating(rating))
  assertStored(targets, checkTargets(targets))
  assertStored(grinder, checkSettings(grinder))

  const archived = checkNewShotEquipment(input)
  if (archived) {
    return { kind: 'keep', reasonKey: archived.which === 'grinder' ? 'grinder_archived' : 'bag_archived' }
  }
  if (outsideBounds(shot.grind, grinder)) return { kind: 'keep', reasonKey: 'grinder_out_of_range' }
  const { taste, strength, overall } = rating
  if (taste === 0 && overall >= 4) return { kind: 'keep', reasonKey: 'dialled_in' }

  // Products use ten-thousandths. Compare before rounding, including at the band edges.
  const dose = toHundredths(shot.doseG)
  const target = dose * toHundredths(targets.targetRatio)
  const radius = dose * 50
  const current = toHundredths(shot.yieldG)
  const min = toHundredths(FIELD_RULES.yieldG.min)
  const max = toHundredths(FIELD_RULES.yieldG.max)
  const candidates: Candidate[] = []
  if (Math.abs(current * 100 - target) > radius) {
    candidates.push({ variable: 'yield', reasonKey: 'ratio_off', value: Math.round(target / 10000) * 100, min, max })
  }

  const finer = taste < 0 && shot.timeS < targets.targetTimeMinS
  const coarser = taste > 0 && shot.timeS > targets.targetTimeMaxS
  if (finer || coarser) {
    const step = toHundredths(grinder.stepSize)
    const increase = finer === (grinder.finerIs === 'higher')
    candidates.push({
      variable: 'grind', reasonKey: finer ? 'sour_fast' : 'bitter_slow',
      value: toHundredths(shot.grind) + (increase ? step : -step),
      min: toHundredths(grinder.minSetting ?? FIELD_RULES.grind.min),
      max: toHundredths(grinder.maxSetting ?? FIELD_RULES.grind.max),
    })
  }

  if (taste !== 0 || strength !== 0) {
    const reasonKey = taste < 0 ? 'sour' : taste > 0 ? 'bitter' : strength < 0 ? 'weak' : 'strong'
    // Round inward to tenths, then express the limits in hundredths like every candidate.
    candidates.push({
      variable: 'yield', reasonKey,
      value: current + (reasonKey === 'sour' || reasonKey === 'strong' ? 200 : -200),
      min: Math.max(min, Math.ceil((target - radius) / 1000) * 10),
      max: Math.min(max, Math.floor((target + radius) / 1000) * 10),
    })
  }

  for (const candidate of candidates) {
    const { variable, reasonKey, value, min, max } = candidate
    const from = variable === 'grind' ? shot.grind : shot.yieldG
    const to = fromHundredths(clamp(value, min, max))
    if (from !== to) return { kind: 'adjust', variable, reasonKey, from, to }
  }
  return { kind: 'keep', reasonKey: candidates.length ? 'limits_reached' : 'balanced' }
}

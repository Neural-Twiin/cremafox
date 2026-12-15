import fc from 'fast-check'
import { expect, test } from 'vitest'
import {
  ADJUST_REASONS, KEEP_REASONS, applySuggestion, suggestNext, validateShotRecipe,
  type SuggestInput, type SuggestionDecision,
} from '../../src/index'
import { deepFreeze, ratedShot } from '../arbitraries'
import { keep } from './fixture'

test('rated shot samples exercise every suggestion reason', () => {
  const inputs = fc.sample(ratedShot, { seed: 1, numRuns: 5000 })
  const reasons = new Set(inputs.map(input => suggestNext(input)?.reasonKey))
  expect(reasons).toEqual(new Set([...KEEP_REASONS, ...ADJUST_REASONS]))
})

function property(name: string, check: (input: SuggestInput, decision: SuggestionDecision) => void) {
  test(name, () => {
    fc.assert(fc.property(ratedShot, input => {
      const decision = suggestNext(input)
      if (!decision) throw new Error('Missing decision for rated shot')
      check(input, decision)
    }), { numRuns: 1000 })
  })
}

property('one keep or one real adjustment per rated shot', ({ shot }, decision) => {
  if (decision.kind === 'keep') {
    expect(KEEP_REASONS).toContain(decision.reasonKey)
    expect(decision).toStrictEqual(keep(decision.reasonKey))
  } else {
    expect(decision.kind).toBe('adjust')
    expect(ADJUST_REASONS).toContain(decision.reasonKey)
    expect(['grind', 'yield']).toContain(decision.variable)
    expect(decision.from).toBe(decision.variable === 'grind' ? shot.grind : shot.yieldG)
    expect(decision.to).not.toBe(decision.from)
  }
})

property('historical shots always respect row E precedence', ({ grinder, bag, coffee, shot }, decision) => {
  if (grinder.archivedAt) expect(decision).toEqual(keep('grinder_archived'))
  else if (bag.archivedAt || coffee.archivedAt) expect(decision).toEqual(keep('bag_archived'))
  else if (shot.grind < (grinder.minSetting ?? 0) || shot.grind > (grinder.maxSetting ?? 1000)) {
    expect(decision).toEqual(keep('grinder_out_of_range'))
  } else {
    expect(['grinder_archived', 'bag_archived', 'grinder_out_of_range']).not.toContain(decision.reasonKey)
  }
})

property('applied adjustments validate today and change exactly one field, never dose', ({ shot, grinder }, decision) => {
  // Count 1,000 applicable cases for each conditional property.
  fc.pre(decision.kind === 'adjust')
  const next = applySuggestion(shot, decision)
  expect(validateShotRecipe(next, grinder).ok).toBe(true)
  const changed = (Object.keys(shot) as (keyof typeof shot)[]).filter(key => shot[key] !== next[key])
  expect(changed).toEqual([decision.variable === 'yield' ? 'yieldG' : 'grind'])
  expect(next.doseG).toBe(shot.doseG)
})

property('adjustments move in the direction of their reason', ({ shot, grinder, targets }, decision) => {
  fc.pre(decision.kind === 'adjust')
  const { reasonKey, variable, from, to } = decision
  if (reasonKey === 'sour_fast' || reasonKey === 'bitter_slow') {
    expect(variable).toBe('grind')
    const finer = grinder.finerIs === 'lower' ? to < from : to > from
    expect(finer).toBe(reasonKey === 'sour_fast')
  } else {
    expect(variable).toBe('yield')
    if (reasonKey === 'ratio_off') {
      const target = targets.targetRatio * shot.doseG
      expect(Math.abs(to - target)).toBeLessThan(Math.abs(from - target))
    } else {
      expect(to > from).toBe(reasonKey === 'sour' || reasonKey === 'strong')
    }
  }
})

property('same input gives the same decision', (input, decision) => {
  expect(suggestNext(input)).toStrictEqual(decision)
})

// structuredClone drops null prototypes on generated records. Preserve them for strict comparison.
function snapshot(input: object): object {
  const copy = Object.create(Object.getPrototypeOf(input))
  for (const [key, value] of Object.entries(input)) {
    copy[key] = value && typeof value === 'object' ? snapshot(value) : value
  }
  return copy
}

test('deep-frozen inputs stay identical to the original snapshot', () => {
  fc.assert(fc.property(ratedShot, input => {
    const before = snapshot(input)
    suggestNext(deepFreeze(input))
    expect(input).toStrictEqual(before)
  }), { numRuns: 1000 })
})

property('taste and strength yield changes stay in band and move by 0.1–2 g', ({ shot, targets }, decision) => {
  fc.pre(decision.kind === 'adjust' && ['sour', 'strong', 'weak', 'bitter'].includes(decision.reasonKey))
  const dose = Math.round(shot.doseG * 10)
  const ratio = Math.round(targets.targetRatio * 10)
  const after = Math.round(decision.to * 10)
  expect(Math.abs(10 * after - dose * ratio)).toBeLessThanOrEqual(5 * dose)
  const sign = ['sour', 'strong'].includes(decision.reasonKey) ? 1 : -1
  const delta = sign * (after - Math.round(shot.yieldG * 10))
  expect(delta).toBeGreaterThan(0)
  expect(delta).toBeLessThanOrEqual(20)
})

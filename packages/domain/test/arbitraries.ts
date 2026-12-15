import fc from 'fast-check'
import type { SuggestInput } from '../src/index'

const integer = (min: number, max: number) => fc.integer({ min, max })
const setting = integer(0, 100000).map(n => n / 100)
// Three independent archive checks must all pass before an adjustment is possible.
const archive = fc.oneof(
  { weight: 10, arbitrary: fc.constant(null) },
  { weight: 1, arbitrary: fc.constant('2026-01-01') },
)
const bounds = fc.record({ minSetting: fc.option(setting), maxSetting: fc.option(setting) })
  .filter(({ minSetting, maxSetting }) => minSetting === null || maxSetting === null || minSetting < maxSetting)

const targets = integer(10, 60).chain(targetTimeMinS => fc.record({
  targetTimeMinS: fc.constant(targetTimeMinS),
  targetTimeMaxS: integer(targetTimeMinS + 1, 90),
  targetRatio: integer(10, 40).map(n => n / 10),
}))

// Include both independent historical values and settings on today's dial.
// Sample inside the band often enough to exercise the taste and strength rows.
export const ratedShot: fc.Arbitrary<SuggestInput> = fc.tuple(bounds, targets, integer(50, 300))
  .chain(([limits, targets, dose]) => {
    const ratio = Math.round(targets.targetRatio * 10)
    const inBand = integer(Math.max(50, Math.ceil(dose * (ratio - 5) / 10)),
      Math.min(1200, Math.floor(dose * (ratio + 5) / 10)))
    const inBounds = integer(Math.round((limits.minSetting ?? 0) * 100),
      Math.round((limits.maxSetting ?? 1000) * 100)).map(n => n / 100)
    return fc.record({
      targets: fc.constant(targets),
      grinder: fc.record({
        stepSize: integer(1, 100000).map(n => n / 100),
        finerIs: fc.constantFrom('lower', 'higher'),
        minSetting: fc.constant(limits.minSetting),
        maxSetting: fc.constant(limits.maxSetting),
        archivedAt: archive,
      }),
      bag: fc.record({ archivedAt: archive }),
      coffee: fc.record({ archivedAt: archive }),
      rating: fc.record({ taste: integer(-2, 2), strength: integer(-1, 1), overall: integer(1, 5) }),
      shot: fc.record({
        doseG: fc.constant(dose / 10),
        yieldG: fc.oneof(inBand, integer(50, 1200)).map(n => n / 10),
        grind: fc.oneof(inBounds, setting),
        timeS: integer(50, 1200).map(n => n / 10),
      }),
    })
  })

export function deepFreeze<T extends object>(input: T): T {
  for (const child of Object.values(input)) {
    if (child !== null && typeof child === 'object') deepFreeze(child)
  }
  return Object.freeze(input)
}

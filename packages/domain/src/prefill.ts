import type { Bounds, Grinder, RecipeCore } from './entities'
import { assertStored, DomainInvariantError } from './errors'
import { checkBounds, checkRecipeCore, outsideBounds } from './validation'

export type PrefillFlag =
  | { kind: 'grind_out_of_range', value: number, min: number | null, max: number | null }
  | { kind: 'grinder_archived', previousGrind: number, grinderName: string }

type Prefill = {
  recipe: { grinderId: string | null, grind: number | null, doseG: number, yieldG: number }
  flags: PrefillFlag[]
}

export function recheckPrefill(
  input: RecipeCore & { grinderId: string },
  grinder: Bounds & Pick<Grinder, 'id' | 'name' | 'archivedAt'>,
): Prefill {
  assertStored(input, checkRecipeCore(input))
  assertStored(grinder, checkBounds(grinder))
  const { grinderId, grind, doseG, yieldG } = input
  if (grinderId !== grinder.id) throw new DomainInvariantError('Prefill grinderId mismatch')
  if (grinder.archivedAt !== null) {
    return {
      recipe: { grinderId: null, grind: null, doseG, yieldG },
      flags: [{ kind: 'grinder_archived', previousGrind: grind, grinderName: grinder.name }],
    }
  }
  const flags: PrefillFlag[] = []
  if (outsideBounds(grind, grinder)) {
    flags.push({ kind: 'grind_out_of_range', value: grind, min: grinder.minSetting, max: grinder.maxSetting })
  }
  return { recipe: { grinderId, grind, doseG, yieldG }, flags }
}

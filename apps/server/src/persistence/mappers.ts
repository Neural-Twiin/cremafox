import type { Household, Login, Person, Grinder, Coffee, CoffeeBag, Shot, Rating, Suggestion, Favourite } from '@crema/domain'
import { KEEP_REASONS, ADJUST_REASONS } from '@crema/domain'
import type * as tables from './schema'

export const household = (row: typeof tables.households.$inferSelect): Household => row
export const login = (row: typeof tables.logins.$inferSelect): Login => row
export const grinder = (row: typeof tables.grinders.$inferSelect): Grinder => row
export const coffee = (row: typeof tables.coffees.$inferSelect): Coffee => row
export const shot = (row: typeof tables.shots.$inferSelect): Shot => {
  const { id, createdAt, personId, bagId, grinderId, grind, doseG, yieldG, timeS, note } = row
  return { id, createdAt, personId, bagId, grinderId, grind, doseG, yieldG, timeS, note }
}
export const favourite = (row: typeof tables.favourites.$inferSelect): Favourite => row

export function bag(row: typeof tables.bags.$inferSelect, householdId: string): CoffeeBag {
  return { ...row, householdId }
}

export function person(row: typeof tables.people.$inferSelect): Person {
  const { id, householdId, createdAt, displayName, language, targetRatio, targetTimeMinS, targetTimeMaxS } = row
  return { id, householdId, createdAt, displayName, language, targetRatio, targetTimeMinS, targetTimeMaxS }
}

export function rating(row: typeof tables.ratings.$inferSelect): Rating {
  const { shotId, createdAt, taste, strength, overall } = row
  return { shotId, createdAt, taste, strength, overall }
}

export function suggestion(row: typeof tables.suggestions.$inferSelect): Suggestion {
  const { shotId, createdAt, kind, variable, from, to } = row
  if (kind === 'keep') {
    const reasonKey = KEEP_REASONS.find(key => key === row.reasonKey)
    if (reasonKey) return { shotId, createdAt, kind, reasonKey }
  } else if (kind === 'adjust' && variable && from !== null && to !== null) {
    const reasonKey = ADJUST_REASONS.find(key => key === row.reasonKey)
    if (reasonKey) return { shotId, createdAt, kind, reasonKey, variable, from, to }
  }
  throw new Error('Invalid stored suggestion')
}

import type { Household, Login, Person, Grinder, Coffee, CoffeeBag, Shot, Rating, Suggestion, Favourite } from '@crema/domain'
import { monotonicFactory } from 'ulid'

export const id = monotonicFactory()
export const createdAt = '2026-12-14T00:00:00.000Z'
export const household: Household = { id: id(), createdAt, name: 'Maison' }
const owned = { householdId: household.id, createdAt }
export const login: Login = { ...owned, id: id(), username: 'chef', passwordHash: 'fixture' }
export const person: Person = {
  ...owned, id: id(), displayName: 'Renée', language: 'fr',
  targetRatio: 2, targetTimeMinS: 25, targetTimeMaxS: 30,
}
const shared = { ...owned, updatedAt: createdAt, archivedAt: null, version: 1 }
export const grinder: Grinder = {
  ...shared, id: id(), name: 'Mill', stepSize: 0.25, finerIs: 'lower', minSetting: null, maxSetting: null,
}
export const bounded: Grinder = { ...grinder, id: id(), minSetting: 0, maxSetting: 20 }
export const coffee: Coffee = {
  ...shared, id: id(), roaster: 'Hills', name: 'Bloom', origin: null, process: null, roastLevel: null,
}
export const bag: CoffeeBag = { ...shared, id: id(), coffeeId: coffee.id, roastDate: null, openedDate: null }
export const shot: Shot = {
  id: id(), createdAt, personId: person.id, bagId: bag.id, grinderId: grinder.id,
  grind: 12.25, doseG: 18.5, yieldG: 36.7, timeS: 22.5, note: null,
}
export const rating: Rating = { shotId: shot.id, createdAt, taste: -1, strength: 0, overall: 3 }
export const adjust: Suggestion = {
  shotId: shot.id, createdAt, kind: 'adjust', reasonKey: 'sour_fast', variable: 'grind', from: 12.25, to: 12,
}
export const second = { ...shot, id: id() }
export const keep: Suggestion = { shotId: second.id, createdAt, kind: 'keep', reasonKey: 'dialled_in' }
export const favourite: Favourite = {
  id: id(), createdAt, personId: person.id, coffeeId: coffee.id,
  shotId: shot.id, activeFrom: createdAt, replacedAt: null,
}
export const replaced: Favourite = { ...favourite, id: id(), shotId: second.id, replacedAt: createdAt }

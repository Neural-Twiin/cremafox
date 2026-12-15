import type { Locale } from './fields'

type RecordBase = { id: string, createdAt: string }
type HouseholdRecord = RecordBase & { householdId: string }
type SharedRecord = HouseholdRecord & { updatedAt: string, version: number, archivedAt: string | null }

export type Household = RecordBase & { name: string }
export type Login = HouseholdRecord & { username: string, passwordHash: string }
export type Person = HouseholdRecord & {
  displayName: string
  language: Locale
  targetRatio: number
  targetTimeMinS: number
  targetTimeMaxS: number
}
export type Grinder = SharedRecord & {
  name: string
  stepSize: number
  finerIs: 'lower' | 'higher'
  minSetting: number | null
  maxSetting: number | null
}
export type Coffee = SharedRecord & {
  roaster: string
  name: string
  origin: string | null
  process: string | null
  roastLevel: string | null
}
export type CoffeeBag = SharedRecord & {
  coffeeId: string
  roastDate: string | null
  openedDate: string | null
}
export type Shot = RecordBase & {
  personId: string
  bagId: string
  grinderId: string
  grind: number
  doseG: number
  yieldG: number
  timeS: number
  note: string | null
}
export type Rating = {
  shotId: string
  createdAt: string
  taste: number
  strength: number
  overall: number
}
export type Favourite = RecordBase & {
  personId: string
  coffeeId: string
  shotId: string
  activeFrom: string
  replacedAt: string | null
}

export type RecipeCore = Pick<Shot, 'grind' | 'doseG' | 'yieldG'>
export type StoredRecipe = RecipeCore & Pick<Shot, 'timeS'>
export type Bounds = Pick<Grinder, 'minSetting' | 'maxSetting'>
export type Equipment = {
  grinder: Pick<Grinder, 'archivedAt'>
  bag: Pick<CoffeeBag, 'archivedAt'>
  coffee: Pick<Coffee, 'archivedAt'>
}

import { sql } from 'drizzle-orm'
import { check, index, integer, primaryKey, real, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core'

const created = () => text('created_at').notNull()
const base = () => ({ id: text('id').primaryKey().notNull(), createdAt: created() })
const shared = () => ({
  ...base(), updatedAt: text('updated_at').notNull(),
  version: integer('version').notNull().default(1), archivedAt: text('archived_at'),
})
const restrict = { onDelete: 'restrict' } as const
export const households = sqliteTable('households', { ...base(), name: text('name').notNull() })
const household = () => text('household_id').notNull().references(() => households.id, restrict)

export const logins = sqliteTable('logins', {
  ...base(), householdId: household().unique(), username: text('username').notNull().unique(),
  passwordHash: text('password_hash').notNull(),
})

export const people = sqliteTable('people', {
  ...base(), householdId: household(), displayName: text('display_name').notNull(),
  language: text('language', { enum: ['en', 'fr'] }).notNull(),
  targetRatio: real('target_ratio').notNull(), targetTimeMinS: integer('target_time_min_s').notNull(),
  targetTimeMaxS: integer('target_time_max_s').notNull(), creationKey: text('creation_key').notNull(),
}, t => [
  uniqueIndex('people_creation').on(t.householdId, t.creationKey),
  check('language', sql`${t.language} IN ('en','fr')`),
])

export const sessions = sqliteTable('sessions', {
  tokenHash: text('token_hash').primaryKey().notNull(), createdAt: created(),
  loginId: text('login_id').notNull().references(() => logins.id, restrict),
  activePersonId: text('active_person_id').references(() => people.id, restrict),
  selectionRevision: integer('selection_revision').notNull().default(0),
  lastUsedAt: text('last_used_at').notNull(), expiresAt: text('expires_at').notNull(),
}, t => [
  index('sessions_expiry').on(t.expiresAt),
  check('revision', sql`${t.selectionRevision} >= 0`),
])

export const grinders = sqliteTable('grinders', {
  ...shared(), householdId: household(), name: text('name').notNull(),
  stepSize: real('step_size').notNull(),
  finerIs: text('finer_is', { enum: ['lower','higher'] }).notNull(),
  minSetting: real('min_setting'), maxSetting: real('max_setting'),
}, t => [check('direction', sql`${t.finerIs} IN ('lower','higher')`)])

export const coffees = sqliteTable('coffees', {
  ...shared(), householdId: household(), roaster: text('roaster').notNull(),
  name: text('name').notNull(), origin: text('origin'), process: text('process'),
  roastLevel: text('roast_level'),
})
const coffee = () => text('coffee_id').notNull().references(() => coffees.id, restrict)
const person = () => text('person_id').notNull().references(() => people.id, restrict)

export const bags = sqliteTable('coffee_bags', {
  ...shared(), coffeeId: coffee(), roastDate: text('roast_date'), openedDate: text('opened_date'),
}, t => [index('bags_coffee').on(t.coffeeId)])

export const shots = sqliteTable('shots', {
  creationKey: text('creation_key'), seq: integer('seq'),
  ...base(), personId: person(),
  bagId: text('bag_id').notNull().references(() => bags.id, restrict),
  grinderId: text('grinder_id').notNull().references(() => grinders.id, restrict),
  grind: real('grind').notNull(), doseG: real('dose_g').notNull(),
  yieldG: real('yield_g').notNull(), timeS: real('time_s').notNull(), note: text('note'),
}, t => [
  uniqueIndex('shots_person_creation_key').on(t.personId, t.creationKey), uniqueIndex('shots_seq').on(t.seq),
  index('shots_history').on(t.personId, t.bagId, t.createdAt),
  index('shots_bag').on(t.bagId), index('shots_grinder').on(t.grinderId),
])
const shot = () => text('shot_id').notNull().references(() => shots.id, restrict)

export const ratings = sqliteTable('ratings', {
  opId: text('op_id'),
  ...base(), shotId: shot().unique(), taste: integer('taste').notNull(),
  strength: integer('strength').notNull(), overall: integer('overall').notNull(),
})

export const suggestions = sqliteTable('suggestions', {
  ...base(), shotId: shot().unique(), kind: text('kind', { enum: ['keep','adjust'] }).notNull(),
  reasonKey: text('reason_key').notNull(), variable: text('variable', { enum: ['grind','yield'] }),
  from: real('from_value'), to: real('to_value'),
}, () => [check('shape', sql`
  (kind = 'keep' AND variable IS NULL AND from_value IS NULL AND to_value IS NULL)
  OR (kind = 'adjust' AND variable IS NOT NULL AND variable IN ('grind','yield')
      AND from_value IS NOT NULL AND to_value IS NOT NULL)`)])

export const favourites = sqliteTable('favourites', {
  ...base(), personId: person(), coffeeId: coffee(), shotId: shot(),
  activeFrom: text('active_from').notNull(), replacedAt: text('replaced_at'),
}, t => [uniqueIndex('active_favourite').on(t.personId, t.coffeeId).where(sql`${t.replacedAt} IS NULL`)])

export const history = sqliteTable('schema_migrations', {
  version: integer('version').primaryKey().notNull(), name: text('name').notNull(),
  appliedAt: text('applied_at').notNull(), appVersion: text('app_version').notNull(),
})

export const creationKeys = sqliteTable('creation_keys', {
  householdId: household(), scope: text('scope', { enum: ['grinder', 'bag'] }).notNull(),
  key: text('key').notNull(), outcome: text('outcome', { enum: ['created', 'refused'] }).notNull(),
  // No record FK. A replay must distinguish a deletion from a new submission.
  recordId: text('record_id'), createdAt: created(),
}, t => [
  primaryKey({ columns: [t.householdId, t.scope, t.key] }),
  check('scope', sql`${t.scope} IN ('grinder', 'bag')`),
  check('outcome', sql`${t.outcome} IN ('created', 'refused')`),
  check('result', sql`(${t.outcome} = 'created') = (${t.recordId} IS NOT NULL)`),
])

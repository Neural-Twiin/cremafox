import type { Coffee, CoffeeBag, Grinder } from '@crema/domain'
import type { Client } from './client'

export type GrinderRow = Omit<Grinder, 'householdId'> & { hasShots: boolean }
export type CoffeeRow = Omit<Coffee, 'householdId'>
export type Summary = Pick<CoffeeRow, 'id' | 'version' | 'roaster' | 'name' | 'archivedAt'>
export type BagRow = Omit<CoffeeBag, 'householdId'> & { hasShots: boolean, coffee: Summary }
type Items = { grinders: GrinderRow, coffees: CoffeeRow, bags: BagRow }
type Lists = Items & { coffees: { openBagCount: number } }
type Details = Items & { coffees: { bags: BagRow[] } }
export type Kind = keyof Items
export type Item = Items[Kind]
export type Target = Summary | Item | Pick<BagRow,'id' | 'version' | 'archivedAt' | 'coffee'>
export const nameOf = (item: Target) => 'coffee' in item ? item.coffee.name : item.name
export const kindOf = (item: Target) => 'coffee' in item ? 'bags' : 'roaster' in item ? 'coffees' : 'grinders'
export const expected = ({ id, roaster, name }: Summary) => ({ coffeeId: id, expectedCoffee: { roaster, name } })

const path = (kind: Kind, id: string) => '/api/' + kind + '/' + encodeURIComponent(id)
export function equipment({ request }: Client) {
  return {
    list: <K extends Kind>(kind: K, active = false) =>
      request<Lists[K][]>('/api/' + kind + (active ? '?active=1' : '')),
    read: <K extends Kind>(kind: K, id: string) => request<Details[K]>(path(kind, id)),
    create: <K extends 'grinders' | 'bags'>(kind: K, body: object, key: string) =>
      request<Items[K]>('/api/' + kind, 'POST', body, { 'Idempotency-Key': key }, [200, 201]),
    edit: (row: Item, changes: object) =>
      request<Item>(path(kindOf(row), row.id), 'PATCH', { ...changes, expectedVersion: row.version }),
    archive: (row: Target, undo = false) => request<Item>(
      path(kindOf(row), row.id) + (undo ? '/unarchive' : '/archive'), 'POST', { expectedVersion: row.version }),
    remove: (row: Item) => request<void>(path(kindOf(row), row.id), 'DELETE', { expectedVersion: row.version }),
  }
}

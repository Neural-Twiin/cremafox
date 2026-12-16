import type { FavouriteDetail } from '../favourites/api'
import type { Rating, Shot, ShotPrefillFlag, SuggestionDecision } from '@crema/domain'
import type { Client } from '../api/client'
import type { BagRow, GrinderRow } from '../api/equipment'

type Decision = (Extract<SuggestionDecision,{ kind: 'adjust' }> |
  (Extract<SuggestionDecision,{ kind: 'keep' }> & { variable: null, from: null, to: null })) & { createdAt: string }
export type Answers = Pick<Rating,'taste' | 'strength' | 'overall'>
type SavedShot = Omit<Shot,'personId'>
export type Bag = Pick<BagRow,'id' | 'coffee' | 'version' | 'archivedAt' | 'openedDate' | 'roastDate'>
export type Detail = SavedShot & {
  bag: Bag & { available: boolean }
  grinder: Omit<GrinderRow,'createdAt' | 'updatedAt' | 'hasShots'>
  rating: Answers & { opId: string, createdAt: string } | null
  suggestion: Decision | null
  coffeeFavourite?: FavouriteDetail | null
  isNewestOnBag: boolean
}
export type NextShot = {
  bag: Detail['bag']
  activeGrinders: GrinderRow[]
  fromShot: Pick<Shot,'id' | 'createdAt'> | null
  favourite: Pick<FavouriteDetail,'id' | 'shotId' | 'activeFrom'> | null
  source: 'favourite' | 'suggestion' | 'empty' | 'unrated'
  suggestion: Decision | null
  recipe: { grinderId: string | null, grind: number | null, doseG: number | null, yieldG: number | null }
  changed: { variable: 'grind' | 'yield', from: number } | null
  flags: ShotPrefillFlag[]
}
export type OpenBag = { bag: BagRow, lastShot: Pick<Shot,'id' | 'doseG' | 'yieldG' | 'timeS' | 'createdAt'>
  & { rated: boolean } | null }

export function shots({ request }: Client, person: string) {
  const headers = { 'X-Crema-Person': person }
  const get = <T>(path: string) => request<T>('/api/'+path,'GET',undefined,headers)
  const keyed = (key: string) => ({ ...headers,'Idempotency-Key': key })
  return {
    open: () => get<OpenBag[]>('open-bags'),
    read: (id: string) => get<Detail>('shots/'+encodeURIComponent(id)),
    list: (id: string) => get<Detail[]>('shots?bagId='+encodeURIComponent(id)),
    next: (id: string) => get<NextShot>('next-shot?bagId='+encodeURIComponent(id)),
    log: (body: object,key: string) => request<SavedShot>('/api/shots','POST',body,keyed(key),[200,201]),
    rate: (id: string,body: object,key: string) =>
      request<Detail>('/api/shots/'+encodeURIComponent(id)+'/rating','PUT',body,keyed(key),[200]),
  }
}

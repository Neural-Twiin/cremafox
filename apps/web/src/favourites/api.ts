import type { Coffee, Favourite, Grinder, Shot } from '@crema/domain'
import type { Client } from '../api/client'

export type FavouriteDetail = Omit<Favourite,'personId' | 'createdAt'> & {
  coffee: Pick<Coffee,'id' | 'roaster' | 'name' | 'archivedAt'>
  grinder: Pick<Grinder,'id' | 'name' | 'stepSize' | 'archivedAt'>
  shot: Omit<Shot,'personId' | 'note'>
}
export type FavouriteHistory = { active: FavouriteDetail | null, earlier: FavouriteDetail[] }
export type Promotion = { changed: boolean, favourite: FavouriteDetail, replaced: FavouriteDetail | null }

export function favourites({ request }: Client, person: string) {
  const headers = { 'X-Crema-Person': person }
  const get = <T>(suffix: string) => request<T>('/api/favourites'+suffix,'GET',undefined,headers)
  const query = (coffee: string) => '?coffeeId='+encodeURIComponent(coffee)
  return {
    list: (coffee?: string) => get<FavouriteDetail[]>(coffee ? query(coffee) : ''),
    history: (coffee: string) => get<FavouriteHistory>('/history'+query(coffee)),
    promote: (shot: string, body: { expectedFavouriteId: string | null }) =>
      request<Promotion>('/api/shots/'+encodeURIComponent(shot)+'/favourite','PUT',body,headers,[200]),
  }
}

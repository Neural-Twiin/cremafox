import type { Locale } from '@crema/domain'
import type { Detail } from '../shots/api'
import { decimal, summary } from '../shots/number-format'
import type { FavouriteDetail } from './api'

export function shotRowFavourite(row: Detail, active: FavouriteDetail | null) {
  if (!row.rating) return 'shotRow.rateToFavourite'
  return active?.shotId === row.id ? 'sugg.isFavourite' : 'sugg.makeFavourite'
}

export function recipeView(shot: FavouriteDetail['shot'], grinder: FavouriteDetail['grinder'], locale: Locale) {
  return { key: 'fav.recipe', params: { ...summary(locale,shot),
    grind: decimal(locale,shot.grind,grinder.stepSize), grinder: grinder.name },
    badge: grinder.archivedAt ? 'common.archivedBadge' : null }
}

export function favouriteHistoryView(row: FavouriteDetail, locale: Locale) {
  const calendar = new Intl.DateTimeFormat(locale,{ dateStyle: 'medium' })
  const from = calendar.format(new Date(row.activeFrom))
  return { recipe: recipeView(row.shot,row.grinder,locale),
    date: row.replacedAt ? { key: 'coffee.favouriteRange', params: { from,to: calendar.format(new Date(row.replacedAt)) } }
      : { key: 'coffee.favouriteSince', params: { date: from } } }
}

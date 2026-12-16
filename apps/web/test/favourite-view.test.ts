import { expect,test } from 'vitest'
import { parseDecimal } from '@crema/domain'
import { favouriteHistoryView,recipeView,shotRowFavourite } from '../src/favourites/favourite-view'
import { prefillView } from '../src/shots/prefill-view'
import { initI18n } from '../src/i18n/index'
import { data,detail,favourite,keep } from './shot-fixture'

test('AC28 hint, badge, promotion even for archived reasons', () => {
  expect(shotRowFavourite({ ...detail,rating: null },null)).toBe('shotRow.rateToFavourite')
  expect(shotRowFavourite(detail,favourite)).toBe('sugg.isFavourite')
  for (const reasonKey of ['balanced','grinder_archived','bag_archived'] as const)
    expect(shotRowFavourite({ ...detail,suggestion: { ...keep,reasonKey } },null)).toBe('sugg.makeFavourite')
})
for (const locale of ['en','fr'] as const) test('AC28 AC28a dates, archive and step edit '+locale,async () => {
  const t = await initI18n(locale)
  const replacedAt = '2026-10-02T12:00:00Z'
  const calendar = new Intl.DateTimeFormat(locale,{ dateStyle: 'medium' })
  const from = calendar.format(new Date(favourite.activeFrom))
  for (const [grind,other] of [[12.25,12],[12.5,13]] as const) {
    const shot = { ...detail,grind }
    const current = { ...favourite,shot }
    const card = favouriteHistoryView(current,locale)
    const earlier = favouriteHistoryView({ ...current,replacedAt,grinder: { ...detail.grinder,archivedAt: replacedAt } },locale)
    expect(card.date).toEqual({ key: 'coffee.favouriteSince',params: { date: from } })
    expect(earlier.date).toEqual({ key: 'coffee.favouriteRange',params: { from,to: calendar.format(new Date(replacedAt)) } })
    expect(earlier.recipe.badge).toBe('common.archivedBadge')
    const value = grind.toLocaleString(locale)
    for (const view of [card.recipe,earlier.recipe,recipeView(shot,shot.grinder,locale)]) {
      expect(t(view.key,view.params)).toContain(value)
      expect(view.params.grind).toBe(value)
    }
    expect(recipeView({ ...shot,grind: other },shot.grinder,locale).params.grind).toBe(String(other))
    const text = prefillView({ ...data,source: 'favourite',favourite: current,suggestion: null,changed: null,
      recipe: { ...data.recipe,grind } },locale).text.grind
    expect(text).toBe(value)
    expect(parseDecimal(text,{ maxDecimals: 2 })).toEqual({ ok: true,value: grind })
  }
})

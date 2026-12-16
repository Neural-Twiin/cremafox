import { adjustmentDelta, grindDirectionChanged, outsideBounds, ratioDirection, type Locale } from '@crema/domain'
import type { Bag, Detail } from './api'
import { decimal } from './number-format'

const titles = {
  sour_fast: 'grindFiner', bitter_slow: 'grindCoarser', ratio_off: 'yieldRatio',
  sour: 'yieldUp', strong: 'yieldUp', bitter: 'yieldDown', weak: 'yieldDown',
}

export function unavailable(bag: Bag) {
  return bag.coffee.archivedAt ? 'coffee' : bag.archivedAt ? 'bag' : null
}

export function suggestionView(shot: Detail, locale: Locale) {
  const { grinder, rating, suggestion: s, bag, isNewestOnBag } = shot
  if (!rating || !s) return null
  const which = unavailable(bag)
  const reversed = grindDirectionChanged(s,grinder)
  let reason = 'reason.'+s.reasonKey
  let params: Record<string,string | number> = {}
  const resolved = (which: string) => {
    reason = 'reason.resolvedSince'
    params = { which }
  }
  switch (s.reasonKey) {
    case 'grinder_archived': if (!grinder.archivedAt) resolved('grinder')
      break
    case 'grinder_out_of_range': if (!outsideBounds(shot.grind,grinder)) resolved('range')
      break
    case 'bag_archived':
      if (!which) resolved('bag')
      else reason = 'reason.'+which+'_archived'
      break
    case 'dialled_in': params = { overall: rating.overall }
      break
    case 'ratio_off': params = { direction: ratioDirection(s) }
      break
    case 'sour': case 'bitter': case 'weak': case 'strong': params = { delta: adjustmentDelta(s) }
  }
  const badge = shot.coffeeFavourite?.shotId === shot.id ? 'sugg.isFavourite' : null
  const button = !badge && s.reasonKey !== 'grinder_archived' && s.reasonKey !== 'bag_archived'
    ? 'sugg.makeFavourite' : null
  const highlight = button && isNewestOnBag && !which && s.reasonKey === 'dialled_in'
  return { reason, params, headline: s.kind === 'keep' ? 'sugg.keep' : 'sugg.adjust.'+titles[s.reasonKey],
    change: s.kind === 'keep' ? null : { key: 'sugg.change.'+s.variable,
      from: decimal(locale,s.from),to: decimal(locale,s.to) },
    badge, button,
    primary: highlight ? button : !isNewestOnBag ? 'common.back' : which ? 'sugg.openNewBag' : 'sugg.logNext',
    secondary: highlight ? 'sugg.logNext' : which ? (which === 'coffee' ? 'sugg.unarchiveCoffee' : 'sugg.unarchiveBag')
      : reversed ? 'sugg.editRating' : null,
    older: !isNewestOnBag && 'sugg.olderShot',
    unavailable: which && s.reasonKey !== 'bag_archived' ? { key: 'sugg.bagUnavailable',which } : null,
    reversed: reversed && 'sugg.directionChanged',
  }
}

export const scoreKey = (field: 'taste' | 'strength' | 'overall',n: number) =>
  'rate.options.'+field+'.'+(field === 'overall' ? 'value' : n < 0 ? 'm'+(-n) : n > 0 ? 'p'+n : '0')

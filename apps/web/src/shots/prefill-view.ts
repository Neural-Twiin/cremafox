import type { Locale } from '@crema/domain'
import type { NextShot } from './api'
import { decimal } from './number-format'

export function prefillView(data: NextShot,locale: Locale) {
  const { source,changed,recipe,activeGrinders,flags } = data
  const grinder = activeGrinders.find(g => g.id === recipe.grinderId)
  const discarded = !changed && data.suggestion?.kind === 'adjust'
  return {
    bannerParams: source === 'favourite' ? { coffee: data.bag.coffee.name } : {},
    banner: 'shot.prefill.'+(discarded ? 'notApplied' : source),
    grinderId: recipe.grinderId ?? '', options: activeGrinders, blocked: !activeGrinders.length,
    text: { grind: decimal(locale,recipe.grind,grinder?.stepSize),doseG: decimal(locale,recipe.doseG),
      yieldG: decimal(locale,recipe.yieldG),timeS: '',note: '' },
    badge: changed && { key: 'shot.changedBadge',field: changed.variable === 'yield' ? 'yieldG' : 'grind',
      from: decimal(locale,changed.from) },
    warnings: flags.map(flag => {
      switch (flag.kind) {
        case 'grinder_archived': return { key: 'shot.grinderArchivedHint',
          value: decimal(locale,flag.previousGrind),grinder: flag.grinderName }
        case 'grind_direction_changed': return { key: 'shot.directionChangedHint',to: decimal(locale,flag.to) }
        case 'grind_out_of_range': return { key: 'shot.grindOutOfRange', value: decimal(locale,flag.value) }
      }
    }),
  }
}

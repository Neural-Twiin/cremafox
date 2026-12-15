import { FIELD_RULES, type Locale } from '@crema/domain'
import type { Preferences, Profile } from '../api/client'

export function sorted(people: Profile[], locale: Locale) {
  const collator = new Intl.Collator(locale)
  return [...people].sort((a, b) => collator.compare(a.displayName, b.displayName) || a.id.localeCompare(b.id))
}

export const ratioRule = FIELD_RULES.targetRatio
export const step = 10 ** -ratioRule.maxDecimals

export function personFormDefaults() {
  return {
    targetRatio: ratioRule.default,
    targetTimeMinS: FIELD_RULES.targetTimeMinS.default,
    targetTimeMaxS: FIELD_RULES.targetTimeMaxS.default,
  }
}

export function formatRatio(value: number, locale: Locale) {
  return value.toLocaleString(locale, { minimumFractionDigits: ratioRule.maxDecimals,
    maximumFractionDigits: ratioRule.maxDecimals, useGrouping: false })
}

export function draftFor(locale: Locale, source: Preferences = {
  language: locale, displayName: '', ...personFormDefaults(),
}) {
  return {
    displayName: source.displayName, language: source.language,
    targetRatio: formatRatio(source.targetRatio, locale),
    targetTimeMinS: String(source.targetTimeMinS), targetTimeMaxS: String(source.targetTimeMaxS),
  }
}

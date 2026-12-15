import type { Locale } from '@crema/domain'
import i18next from 'i18next'
import { remembered } from '../session/remembered'

export function resolveLanguage(languages: readonly string[], stored: string | null): Locale {
  if (stored === 'en' || stored === 'fr') return stored
  for (const language of languages) {
    const primary = language.toLowerCase().split('-')[0]
    if (primary === 'fr' || primary === 'en') return primary
  }
  return 'en'
}

export function deviceLanguage() {
  return resolveLanguage(navigator.languages, remembered('crema.deviceLanguage'))
}

export function applyLanguage(locale: Locale) {
  if (i18next.language !== locale) void i18next.changeLanguage(locale)
  document.documentElement.lang = locale
  document.title = i18next.t('app.name', { lng: locale })
}

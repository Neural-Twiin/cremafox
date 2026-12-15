import { SUPPORTED_LOCALES, type Locale } from '@crema/domain'
import i18next from 'i18next'
import ICU from 'i18next-icu'
import { initReactI18next } from 'react-i18next'
import en from './locales/en.json'
import fr from './locales/fr.json'

export function initI18n(lng: Locale) {
  return i18next.use(ICU).use(initReactI18next).init({
    lng,
    supportedLngs: [...SUPPORTED_LOCALES],
    fallbackLng: false,
    resources: { en: { translation: en }, fr: { translation: fr } },
    interpolation: { escapeValue: false },
  })
}

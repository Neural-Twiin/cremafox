import { createRoot } from 'react-dom/client'
import { App } from './App'
import { initI18n } from './i18n'

// shortcut: browser-language placeholder, replaced by the profile/pre-sign-in rule in M1-05
const locale = navigator.languages[0]?.toLowerCase().startsWith('fr') ? 'fr' : 'en'
const t = await initI18n(locale)
document.documentElement.lang = locale
document.title = t('app.name')
createRoot(document.getElementById('root')!).render(<App />)

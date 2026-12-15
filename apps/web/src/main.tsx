import './styles.css'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router'
import { App } from './App'
import { initI18n } from './i18n'
import { deviceLanguage } from './i18n/language'

await initI18n(deviceLanguage())
createRoot(document.getElementById('root')!).render(<BrowserRouter><App /></BrowserRouter>)

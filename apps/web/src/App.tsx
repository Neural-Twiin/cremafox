import { useTranslation } from 'react-i18next'

export function App() {
  const { t } = useTranslation()
  return (
    <main>
      <p>Hello</p>
      <h1>{t('app.name')}</h1>
      <p>{t('app.tagline')}</p>
    </main>
  )
}

import { useTranslation } from 'react-i18next'
import { useSession } from '../session/session-context'

export function TopBar({ back }: { back?: () => void }) {
  const { t } = useTranslation()
  const { locale, toggle, busy } = useSession()
  const fr = locale === 'fr'
  return <header>
    {back && <button className="plain" disabled={busy} onClick={back}>{t('common.back')}</button>}
    <strong>{t('app.name')}</strong>
    <button className="plain" onClick={toggle} lang={fr ? 'en' : 'fr'}>
      {t(fr ? 'lang.toggle.toEn' : 'lang.toggle.toFr')}
    </button>
  </header>
}

export function Notice() {
  const { notice, busy, expired } = useSession()
  const { t } = useTranslation()
  if (!notice) return null
  const proceed = expired && notice.name
  return <div role="alert">
    {t(notice.key, { name: notice.name })}
    {notice.retry && <button disabled={busy} onClick={notice.retry}>
      {proceed ? t('session.continueAs', { name: notice.name }) : t('common.tryAgain')}
    </button>}
  </div>
}

import { useTranslation } from 'react-i18next'
import { useSession } from '../session/session-context'
import { TopBar } from '../shell/TopBar'

export function Unreachable() {
  const { t } = useTranslation()
  const { notice, busy, boot } = useSession()
  return <>
    <TopBar />
    <main>
      <h1>{t('boot.unreachable.title')}</h1>
      <p role="alert">{t(notice?.key ?? 'boot.unreachable.body')}</p>
      <button className="primary" disabled={busy} onClick={notice?.retry ?? (() => boot())}>
        {t('common.tryAgain')}
      </button>
    </main>
  </>
}

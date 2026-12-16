import { useTranslation } from 'react-i18next'

export function StaleBagNotice({ load,busy }: { load: () => void,busy: boolean }) {
  const { t } = useTranslation()
  return <div role="alert">
    <strong>{t('error.stale_bag.title')}</strong>
    <p>{t('error.stale_bag.body')}</p>
    <button type="button" disabled={busy} onClick={load}>{t('error.stale_bag.reload')}</button>
  </div>
}

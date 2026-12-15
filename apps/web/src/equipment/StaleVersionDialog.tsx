import { useTranslation } from 'react-i18next'
import { Modal } from '../session/SessionExpiredDialog'
import type { Edits } from './edit-diff'

export function EditsCard({ edits }: { edits: Edits }) {
  const { t } = useTranslation()
  return edits.length ? <section className="card">
    <h2>{t('error.stale_version.yourEdits')}</h2>
    <dl>{edits.map(({ field, value }) => <div key={field}><dt>{field}</dt><dd>{value}</dd></div>)}</dl>
  </section> : null
}

export function StaleVersionDialog({ deleted, name, edits, reload, back, busy, error }: {
  deleted: boolean, name: string, edits: Edits, reload: () => void, back: () => void, busy: boolean, error?: string
}) {
  const { t } = useTranslation()
  const title = deleted ? t('notice.deletedMeanwhile', { name }) : t('error.stale_version.title')
  return <Modal label={title}>
    <h2>{title}</h2>
    {!deleted && <p>{t('error.stale_version.body', { name })}</p>}
    <EditsCard edits={edits} />
    {error && <p role="alert">{error}</p>}
    <button className="primary" disabled={busy} onClick={deleted ? back : reload}>
      {t(deleted ? 'common.back' : 'common.reload')}
    </button>
  </Modal>
}

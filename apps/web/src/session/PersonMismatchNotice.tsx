import { useTranslation } from 'react-i18next'
import { useSession } from './session-context'
import { Modal } from './SessionExpiredDialog'

export function PersonMismatchNotice() {
  const { t } = useTranslation()
  const { boot } = useSession()
  return <Modal label={t('error.person_mismatch')}>
    <p role="alert">{t('error.person_mismatch')}</p>
    <button className="primary" autoFocus onClick={() => boot()}>{t('common.reload')}</button>
  </Modal>
}

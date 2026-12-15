import { useLayoutEffect, useRef, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { SignInForm } from '../screens/SignIn'
import { Notice } from '../shell/TopBar'
import { useSession } from './session-context'

export function Modal({ label, children }: { label: string, children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useLayoutEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])
  return <dialog ref={ref} aria-label={label} onCancel={event => event.preventDefault()}>
    <div className="stack">{children}</div>
  </dialog>
}

export function SessionExpiredDialog() {
  const { t } = useTranslation()
  const { notice } = useSession()
  return <Modal label={t('signin.title')}>
    <h2>{t('signin.title')}</h2>
    {notice ? <Notice /> : <>
      <p role="alert">{t('error.session_expired')}</p>
      <SignInForm />
    </>}
  </Modal>
}

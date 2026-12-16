import { useEffect, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { ApiError } from '../api/client'
import { equipment } from '../api/equipment'
import { useSession } from '../session/session-context'
import { BottomNav } from '../shell/BottomNav'
import { PersonChip } from '../shell/PersonChip'
import { Notice } from '../shell/TopBar'

export function Layout({ title, back, children }: { title?: string, back?: () => void, children: ReactNode }) {
  const { t } = useTranslation()
  const { expired } = useSession()
  return <>
    <header>
      {back && <button className="plain" onClick={back}>{t('common.back')}</button>}
      {title ? <h1>{title}</h1> : <strong>{t('app.name')}</strong>}
      <PersonChip />
    </header>
    <main>{!expired && <Notice />}{children}</main>
    {!back && <BottomNav />}
  </>
}

// Mount once per route. Session renewal must not replace an editor with a fresh copy.
export function Load<T>({ read, children, back, initial, failure = 'equipment.loadFailed' }: {
  failure?: string
  initial?: T
  read: (client: ReturnType<typeof equipment>) => Promise<T>, children: (data: T) => ReactNode, back?: () => void
}) {
  const { api, expired, personalError } = useSession()
  const { t } = useTranslation()
  const [data, setData] = useState<T | undefined>(initial)
  const [error, setError] = useState('')
  useEffect(() => {
    if (expired || (data !== undefined && data !== initial) || error) return
    let current = true
    read(equipment(api)).then(value => {
      if (current) setData(value)
    }).catch(reason => {
      if (current && !personalError(reason)) setError(reason instanceof ApiError && reason.status === 404
        ? 'equipment.missing' : failure)
    })
    return () => { current = false }
  }, [expired, error])
  if (data !== undefined && !error) return children(data)
  if (!error) return <main aria-busy="true" />
  return <Layout title={t('app.name')} back={back}>
    <p role="alert">{t(error)}</p>
    <button onClick={() => setError('')}>{t('common.tryAgain')}</button>
  </Layout>
}

export function Badge() {
  const { t } = useTranslation()
  return <span className="badge">{t('common.archivedBadge')}</span>
}

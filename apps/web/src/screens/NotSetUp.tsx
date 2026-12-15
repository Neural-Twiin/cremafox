import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useSession } from '../session/session-context'
import { TopBar } from '../shell/TopBar'

const command = 'docker compose run --rm crema crema setup'

export function NotSetUp() {
  const { t } = useTranslation()
  const { api, boot } = useSession()
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const code = useRef<HTMLElement>(null)

  async function copy() {
    try {
      await navigator.clipboard.writeText(command)
      setMessage('setup.copied')
    } catch {
      window.getSelection()?.selectAllChildren(code.current!)
      setMessage('setup.copyFailed')
    }
  }

  async function reload() {
    setBusy(true)
    try {
      if ((await api.health()).status === 'setup_required') setMessage('setup.stillNotReady')
      else await boot()
    } catch {
      setMessage('boot.unreachable.body')
    } finally {
      setBusy(false)
    }
  }

  return <>
    <TopBar />
    <main>
      <h1>{t('setup.title')}</h1>
      <p>{t('setup.body')}</p>
      <code ref={code}>{command}</code>
      <button onClick={copy}>{t('setup.copy')}</button>
      {message && <div role={message === 'setup.copied' ? 'status' : 'alert'}>{t(message)}</div>}
      <p>{t('setup.then')}</p>
      <p className="hint">{t('setup.why')}</p>
      <button className="primary" disabled={busy} onClick={reload}>{t('common.reload')}</button>
    </main>
  </>
}

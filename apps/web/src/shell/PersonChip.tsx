import { useId, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation, useNavigate } from 'react-router'
import { useSession } from '../session/session-context'

export function Avatar({ name }: { name: string }) {
  return <span className="avatar" aria-hidden="true">{[...name][0]?.toUpperCase()}</span>
}

export function PersonChip() {
  const { active, switchPerson, logout, busy } = useSession()
  const { t } = useTranslation()
  const id = useId()
  const panel = useRef<HTMLDivElement>(null)
  const navigate = useNavigate()
  const { pathname } = useLocation()
  if (!active) return null
  const name = active.displayName
  return <>
    <button className="chip" disabled={busy} popoverTarget={id} aria-label={t('chip.label', { name })}>
      <span className="avatar" aria-hidden="true" data-initial={[...name][0]?.toUpperCase()} />
      <span className="name">{name}</span>
    </button>
    <div id={id} ref={panel} popover="auto" role="group" aria-label={t('chip.menu')}
      onClick={() => panel.current?.hidePopover()}>
      <div className="stack">
        <button onClick={switchPerson}>{t('menu.switch')}</button>
        <button onClick={() => { if (pathname !== '/settings') void navigate('/settings', { state: { from: pathname } }) }}>
          {t('menu.settings')}
        </button>
        <button onClick={logout}>{t('menu.signout')}</button>
      </div>
    </div>
  </>
}

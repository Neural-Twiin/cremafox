import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'
import { useSession } from '../session/session-context'
import { Avatar } from '../shell/PersonChip'
import { Notice, TopBar } from '../shell/TopBar'
import { sorted } from './person-form-model'

export function PersonPicker() {
  const { t } = useTranslation()
  const { household, people, pick, previous, back, busy, notice, logout, locale, expired } = useSession()
  const navigate = useNavigate()
  const blocked = busy || notice?.key === 'error.session_unknown' && !!notice.retry
  return <>
    <TopBar back={previous && back} />
    <main>
      <h1>{t('picker.title')}</h1>
      <p className="hint">{t('picker.household', { household })}</p>
      {!expired && <Notice />}
      <ul className="people">
        {sorted(people, locale).map(profile => <li key={profile.id}>
          <button disabled={blocked} onClick={() => pick(profile)}>
            <Avatar name={profile.displayName} />
            <span>{profile.displayName}</span>
            <span className="badge">{t('lang.badge.' + profile.language)}</span>
          </button>
        </li>)}
      </ul>
      <button disabled={blocked} onClick={() => navigate('/people/new')}>{t('picker.add')}</button>
      <button className="plain" disabled={busy} onClick={logout}>{t('menu.signout')}</button>
    </main>
  </>
}

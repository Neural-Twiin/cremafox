import { useTranslation } from 'react-i18next'
import { useSession } from '../session/session-context'
import { BottomNav } from '../shell/BottomNav'
import { PersonChip } from '../shell/PersonChip'
import { Notice } from '../shell/TopBar'

// shortcut: placeholder until M1-06/M1-07 fill this screen
export function Placeholder({ screen }: { screen: 'home' | 'coffees' | 'grinders' }) {
  const { t } = useTranslation()
  const { expired } = useSession()
  return <>
    <header><h1>{t(screen + '.title')}</h1><PersonChip /></header>
    <main>{!expired && <Notice />}</main>
    <BottomNav />
  </>
}

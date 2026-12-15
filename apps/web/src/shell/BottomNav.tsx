import { useTranslation } from 'react-i18next'
import { NavLink } from 'react-router'

export function BottomNav() {
  const { t } = useTranslation()
  return <nav>
    <NavLink to="/" end>{t('nav.brew')}</NavLink>
    <NavLink to="/coffees">{t('nav.coffees')}</NavLink>
    <NavLink to="/grinders">{t('nav.grinders')}</NavLink>
  </nav>
}

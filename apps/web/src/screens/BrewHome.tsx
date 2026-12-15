import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { Layout, Load } from '../equipment/Layout'

// shortcut: S4 shows the checklist even when both steps are done, until CREMA-9 adds the open-bag cards
export function BrewHome() {
  const { t } = useTranslation()
  return <Load read={client => Promise.all([client.list('grinders', true), client.list('bags', true)])}>
    {([grinders, bags]) => <Layout title={t('app.name')}>
      <Link to="/bags/new">{t('home.openBag')}</Link>
      <h2>{t('home.emptyTitle')}</h2>
      <ol className="records">
        <li><Link className={grinders.length ? 'complete' : 'primary'} to="/grinders/new" state={{ from: '/' }}>
          {t('home.stepGrinder')}{grinders.length > 0 && <span className="badge">{t('common.done')}</span>}
        </Link></li>
        <li><Link className={bags.length ? 'complete' : grinders.length ? 'primary' : ''} to="/bags/new">
          {t('home.stepBag')}{bags.length > 0 && <span className="badge">{t('common.done')}</span>}
        </Link></li>
        <li className="hint">{t('home.stepShot')}</li>
      </ol>
    </Layout>}
  </Load>
}

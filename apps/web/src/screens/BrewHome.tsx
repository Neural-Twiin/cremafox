import { favourites } from '../favourites/api'
import { useSession } from '../session/session-context'
import { shots } from '../shots/api'
import { OpenBagCard } from '../shots/OpenBagCard'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { Layout, Load } from '../equipment/Layout'

export function BrewHome() {
  const { t } = useTranslation()
  const { api, active } = useSession()
  return <Load failure="error.loadFailed" read={client => Promise.all([client.list('grinders', true), shots(api,active!.id).open(),
    favourites(api,active!.id).list()])}>
    {([grinders, bags,list]) => <Layout>
      <Link to="/bags/new">{t('home.openBag')}</Link>
      {grinders.length > 0 && bags.length > 0 ? <>
        <h1>{t('home.title')}</h1>
        <ul className="records">{bags.map(row => <OpenBagCard key={row.bag.id} row={row} favourite={list.some(f => f.coffeeId === row.bag.coffee.id)} />)}</ul>
      </> : <>
        <h1>{t('home.emptyTitle')}</h1>
        <ol className="records">
          <li><Link className={grinders.length ? 'complete' : 'primary'} to="/grinders/new" state={{ from: '/' }}>
            {t('home.stepGrinder')}{grinders.length > 0 && <span className="badge">{t('common.done')}</span>}
          </Link></li>
          <li><Link className={bags.length ? 'complete' : grinders.length ? 'primary' : ''} to="/bags/new">
            {t('home.stepBag')}{bags.length > 0 && <span className="badge">{t('common.done')}</span>}
          </Link></li>
          <li className="hint">{t('home.stepShot')}</li>
        </ol>
      </>}
    </Layout>}
  </Load>
}

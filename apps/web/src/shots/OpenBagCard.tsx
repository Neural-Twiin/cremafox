import { FavouriteMark } from '../favourites/FavouriteMark'
import { Link } from 'react-router'
import { useTranslation } from 'react-i18next'
import { useSession } from '../session/session-context'
import type { OpenBag } from './api'
import { summary } from './number-format'

export function OpenBagCard({ row: { bag,lastShot }, favourite }: { favourite: boolean, row: OpenBag }) {
  const { t } = useTranslation()
  const { locale } = useSession()
  const path = '/bags/'+bag.id
  const unrated = lastShot && !lastShot.rated
  return <li className="card shot-card">
    <Link to={path}>
      <strong>{favourite && <FavouriteMark />}{bag.coffee.name}</strong>
      <span>{bag.coffee.roaster}</span>
      {bag.openedDate && <span>{t('bagDetail.opened',{ date: bag.openedDate })}</span>}
      <span>{lastShot ? t('home.lastShot',summary(locale,lastShot)) : t('home.noShotsYet')}</span>
      {unrated && <span className="badge">{t('home.unrated')}</span>}
    </Link>
    {unrated && <Link className="primary" to={'/shots/'+lastShot.id+'/rate'}>{t('home.rateLast')}</Link>}
    <Link className={unrated ? 'secondary' : 'primary'} to={path+'/shots/new'}>{t('home.nextShot')}</Link>
  </li>
}

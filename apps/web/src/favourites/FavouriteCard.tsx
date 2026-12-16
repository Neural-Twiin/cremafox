import { useTranslation } from 'react-i18next'
import { useSession } from '../session/session-context'
import type { FavouriteDetail, FavouriteHistory } from './api'
import { favouriteHistoryView, type recipeView } from './favourite-view'
import { Star } from './FavouriteMark'

export function Recipe({ view }: { view: ReturnType<typeof recipeView> }) {
  const { t } = useTranslation()
  return <p>{t(view.key,view.params)} {view.badge && <span className="badge">{t(view.badge)}</span>}</p>
}

export function FavouriteCard({ row }: { row: FavouriteDetail }) {
  const { t } = useTranslation()
  const { locale } = useSession()
  const { recipe,date } = favouriteHistoryView(row,locale)
  return <div className="card favourite">
    {!row.replacedAt && <h2><Star />{t('coffee.favouriteTitle')}</h2>}
    <Recipe view={recipe} />
    <span className="hint">{t(date.key,date.params)}</span>
  </div>
}

export function CoffeeHistory({ history }: { history: FavouriteHistory }) {
  const { t } = useTranslation()
  return <>
    {history.active ? <FavouriteCard row={history.active} /> : <p className="hint">{t('coffee.noFavourite')}</p>}
    {history.earlier.length > 0 && <>
      <h2>{t('coffee.favouriteHistory')}</h2>
      <ol className="records">{history.earlier.map(row => <li key={row.id}><FavouriteCard row={row} /></li>)}</ol>
    </>}
  </>
}

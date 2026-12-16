import { favourites,type FavouriteDetail } from '../favourites/api'
import { FavouriteAction,type Button } from '../favourites/FavouriteAction'
import { FavouriteCard } from '../favourites/FavouriteCard'
import { shotRowFavourite } from '../favourites/favourite-view'
import { useId,useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link,useParams } from 'react-router'
import { Badge,Layout,Load } from '../equipment/Layout'
import { Toast } from '../equipment/Toast'
import { useArchiveActions } from '../equipment/use-archive-actions'
import { useSession } from '../session/session-context'
import { shots,type Detail } from './api'
import { BagActions } from './BagActions'
import { decimal,summary } from './number-format'
import { scoreKey,suggestionView,unavailable } from './suggestion-view'

export function Scores({ shot }: { shot: Detail }) {
  const { t } = useTranslation()
  const r = shot.rating
  return r ? <span>{t('rate.scores',{ taste: t(scoreKey('taste',r.taste)),
    strength: t(scoreKey('strength',r.strength)),overall: r.overall })}</span>
    : <span className="badge">{t('shotRow.notRated')}</span>
}

function HistoryRow({ shot,current,button }: { shot: Detail,current: FavouriteDetail | null,button: Button }) {
  const action = shotRowFavourite(shot,current)
  const { locale } = useSession()
  const { t } = useTranslation()
  const view = suggestionView(shot,locale)
  const recipeId = useId()
  const path = '/shots/'+shot.id
  return <li className="card shot-card">
    <time dateTime={shot.createdAt}>{new Date(shot.createdAt).toLocaleString(locale)}</time>
    <strong id={recipeId}>{t('rate.summary',{ ...summary(locale,shot),grind: decimal(locale,shot.grind,shot.grinder.stepSize) })}</strong>
    <span>{shot.grinder.name}</span>{shot.grinder.archivedAt && <Badge />}
    {shot.note && <p>{shot.note}</p>}
    <Scores shot={shot} />
    {view && <Link to={path+'/suggestion'}>{view.change
      ? t('shotRow.suggestion',{ change: t(view.change.key,{ ...view.change }) }) : t('shotRow.keep')}</Link>}
    <Link className="secondary" to={path+'/rate'}>{t(shot.rating ? 'sugg.editRating' : 'shotRow.rate')}</Link>
    {action === 'sugg.makeFavourite' ? button(shot,false,recipeId) :
      <span className={shot.rating ? 'badge' : 'hint'}>{t(action)}</span>}
  </li>
}

export function BagShots() {
  const { bagId } = useParams()
  const { t } = useTranslation()
  const { api,active } = useSession()
  const [revision,set] = useState(0)
  const [changed,warn] = useState(false)
  function reload(conflict = false) { warn(conflict); set(n => n+1) }
  const archive = useArchiveActions(() => reload())
  return <Load failure="error.loadFailed" key={bagId!+revision} read={async client => {
    const bag = await client.read('bags',bagId!)
    const [coffee,rows,list] = await Promise.all([client.read('coffees',bag.coffee.id),
      shots(api,active!.id).list(bag.id),favourites(api,active!.id).list(bag.coffee.id)])
    return { bag,coffee,rows,initial: list[0] ?? null }
  }}>{({ bag,coffee,rows,initial }) => <Layout title={coffee.name}>
    {archive.notice && <p role="alert">{archive.notice}</p>}
    {changed && <p role="alert">{t('sugg.changedMeanwhile')}</p>}
    <div className="card">
      <strong>{coffee.roaster}</strong>
      {unavailable(bag) && <Badge />}
      {coffee.origin && <span>{coffee.origin}</span>}
      {coffee.process && <span>{coffee.process}</span>}
      {coffee.roastLevel && <span>{coffee.roastLevel}</span>}
      {bag.roastDate && <span>{t('bagDetail.roasted',{ date: bag.roastDate })}</span>}
      {bag.openedDate && <span>{t('bagDetail.opened',{ date: bag.openedDate })}</span>}
      <Link to={'/bags/'+bag.id+'/edit'}>{t('common.edit')}</Link>
      {!bag.archivedAt && <button disabled={archive.busy} onClick={() => archive.act(bag)}>{t('common.archive')}</button>}
    </div>
    <BagActions bag={bag} reload={reload} />
    <FavouriteAction initial={initial} rows={rows} screen="bag">{(current,button) => <>
      {current && <FavouriteCard row={current} />}
      <h2>{t('bagDetail.yourShots')}</h2>
      {!rows.length && <p>{t('bagDetail.noShots')}</p>}
      <ul className="records">{rows.map(shot =>
        <HistoryRow key={shot.id} shot={shot} current={current} button={button} />)}</ul>
    </>}</FavouriteAction>
    <Toast busy={archive.busy} undo={archive.act} />
  </Layout>}</Load>
}

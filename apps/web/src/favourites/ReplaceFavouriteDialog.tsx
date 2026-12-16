import { useId,useLayoutEffect,useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { useSession } from '../session/session-context'
import type { Detail } from '../shots/api'
import type { FavouriteDetail } from './api'
import { Recipe } from './FavouriteCard'
import { recipeView } from './favourite-view'

export function ReplaceFavouriteDialog({ current,shot,notice,choose }: {
  current: FavouriteDetail,shot: Detail,notice?: string,choose: (action: 'replace' | 'cancel') => void
}) {
  const { locale } = useSession()
  const { t } = useTranslation()
  const ref = useRef<HTMLDialogElement>(null)
  const cancel = useRef<HTMLButtonElement>(null)
  const id = useId()
  useLayoutEffect(() => {
    const dialog = ref.current!
    cancel.current!.autofocus = true
    dialog.showModal()
    return () => dialog.close()
  },[])
  const coffee = current.coffee.name
  return <dialog className="comparison" ref={ref} aria-labelledby={id} aria-describedby={id+'-body'}
    onClose={event => {
      const dialog = event.currentTarget
      const replace = dialog.returnValue === 'replace'
      dialog.returnValue = ''
      choose(replace ? 'replace' : 'cancel')
    }}>
    <form method="dialog" aria-labelledby={id}>
      <h1 id={id}>{t('fav.replaceTitle')}</h1>
      <div id={id+'-body'}>
        {notice && <p role="alert">{t(notice,{ coffee })}</p>}
        <p>{t('fav.replaceBody',{ coffee })}</p>
      </div>
      <div className="columns">
        <div><h2>{t('fav.current')}</h2><Recipe view={recipeView(current.shot,current.grinder,locale)} /></div>
        <div><h2>{t('fav.new')}</h2><Recipe view={recipeView(shot,shot.grinder,locale)} /></div>
      </div>
      <button type="submit" className="primary" value="replace">{t('fav.replace')}</button>
      <button type="submit" value="cancel" ref={cancel}>{t('common.cancel')}</button>
    </form>
  </dialog>
}

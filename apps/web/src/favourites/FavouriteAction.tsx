import { useEffect,useState,type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { useToast } from '../equipment/Toast'
import { useSession } from '../session/session-context'
import type { Detail } from '../shots/api'
import { favourites,type FavouriteDetail } from './api'
import { favouriteResult,favouriteSubmission,resumeFavourite,type Target } from './favourite-submission'
import { Star } from './FavouriteMark'
import { ReplaceFavouriteDialog } from './ReplaceFavouriteDialog'

type Current = FavouriteDetail | null
export type Button = (shot: Detail, primary?: boolean, description?: string) => ReactNode

export function FavouriteAction({ initial,rows,screen,children }: {
  initial: Current, rows: Detail[], screen: Target['screen'], children: (current: Current,button: Button) => ReactNode
}) {
  const { t } = useTranslation()
  const { api,active,personalError,interrupted,setInterrupted } = useSession()
  const { show } = useToast()
  const personId = active!.id
  const [state,set] = useState(() => {
    const pending = interrupted?.pending
    const resume = pending?.screen === screen && rows.some(row => row.id === pending.shotId)
    return resumeFavourite(initial,personId,resume ? pending : undefined)
  })
  useEffect(() => { setInterrupted(undefined) },[])
  async function act(action: Target | 'replace' | 'retry' | 'cancel') {
    const next = favouriteSubmission(state,action)
    set(next)
    if (next.phase !== 'sending') return
    show()
    const { pending } = next
    const result = await favourites(api,personId).promote(pending.shotId,pending.body)
      .catch((e: unknown) => e instanceof Error ? e : Error('Promotion failed'))
    const after = favouriteResult(next,result)
    set(after)
    if (after.phase === 'done') show(after.toast)
    if (result instanceof Error && personalError(result)) {
      const { shotId,bagId } = pending
      setInterrupted({ target: { personId,screen,shotId,bagId },
        pending: after.phase === 'sessionExpired' ? pending : undefined })
    }
  }
  const button: Button = (shot,primary,description) => {
    if (state.phase === 'unconfirmed' && state.pending.shotId === shot.id) return <>
      <p role="alert">{t('fav.unconfirmed')}</p>
      <button type="button" onClick={() => act('retry')}>{t('common.tryAgain')}</button>
    </>
    return <button type="button" aria-describedby={description} className={primary ? 'primary' : 'secondary'}
      disabled={state.phase === 'sending' || state.phase === 'unconfirmed' || state.phase === 'sessionExpired'}
      onClick={() => act({ personId,screen,shotId: shot.id,bagId: shot.bagId })}>
      {primary && <Star />}{t('sugg.makeFavourite')}
    </button>
  }
  return <>
    {state.phase === 'idle' && state.notice && <p role="alert">{t(state.notice,{ coffee: rows[0]?.bag.coffee.name })}</p>}
    {children(state.current,button)}
    {state.phase === 'confirming' && <ReplaceFavouriteDialog current={state.current}
      shot={rows.find(row => row.id === state.target.shotId)!} notice={state.notice} choose={act} />}
  </>
}

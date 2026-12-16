import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { ApiError,errorKey } from '../api/client'
import { equipment } from '../api/equipment'
import { useSession } from '../session/session-context'
import type { Bag } from './api'
import { unavailable } from './suggestion-view'

export function BagActions({ bag, reload, actions }: {
  bag: Bag, reload: (conflict?: boolean) => void, actions?: { primary: string, secondary: string | null }
}) {
  const { t } = useTranslation()
  const { api,personalError } = useSession()
  const [busy,setBusy] = useState(false)
  const [error,setError] = useState('')
  const which = unavailable(bag)
  const primary = actions?.primary ?? (which ? 'sugg.openNewBag' : 'home.nextShot')
  const restoreLabel = actions?.secondary ?? (which === 'coffee' ? 'sugg.unarchiveCoffee' : 'sugg.unarchiveBag')
  const path = '/bags/'+bag.id
  async function restore() {
    setBusy(true)
    try {
      await equipment(api).archive(which === 'coffee' ? bag.coffee : bag,true)
      reload()
    } catch (e) {
      if (e instanceof ApiError && (e.status === 409 || e.status === 404)) reload(true)
      else if (!personalError(e)) setError(errorKey(e))
    } finally { setBusy(false) }
  }
  return <>
    <Link className="primary" to={primary === 'common.back' ? path : which ? '/bags/new' : path+'/shots/new'}>
      {t(primary)}
    </Link>
    {which && <button type="button" disabled={busy} onClick={restore}>
      {t(restoreLabel)}
    </button>}
    {error && <p role="alert">{t(error)}</p>}
  </>
}

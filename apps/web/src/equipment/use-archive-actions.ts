import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ApiError, errorKey, unauthorized } from '../api/client'
import { equipment, kindOf, nameOf, type Item, type Target } from '../api/equipment'
import { useSession } from '../session/session-context'
import { useToast } from './Toast'

export function useArchiveActions(refresh: (id: string, item?: Item) => void) {
  const { api } = useSession()
  const { t } = useTranslation()
  const { show } = useToast()
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const client = equipment(api)

  async function change(row: Target, destination?: string) {
    const restoring = !!row.archivedAt
    const result = await client.archive(row, restoring)
    const hidden = 'coffee' in result && result.coffee.archivedAt
    const key = !restoring ? 'archive.done' : hidden ? 'unarchive.bagHidden' : 'unarchive.done'
    const undo = !restoring && result.version === row.version + 1 ? result : undefined
    show({ key, name: nameOf(result), undo }, destination)
    return result
  }

  // Another record on screen changed. Refresh just that record, never the editor's draft.
  async function act(row: Target) {
    setBusy(true)
    show()
    setNotice('')
    try {
      try {
        refresh(row.id, await change(row))
      } catch (error) {
        if (!(error instanceof ApiError) || error.code !== 'stale_version') throw error
        refresh(row.id, await client.read(kindOf(row), row.id))
        setNotice(t('error.stale_version.action', { name: nameOf(row) }))
      }
    } catch (error) {
      if (error instanceof ApiError && error.code === 'not_found') {
        refresh(row.id)
        setNotice(t('notice.deletedMeanwhile', { name: nameOf(row) }))
      } else if (!unauthorized(error)) setNotice(t(errorKey(error)))
    } finally { setBusy(false) }
  }
  return { act, busy, notice, change }
}

import { useLayoutEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { kindOf, nameOf, type Item } from '../api/equipment'

export function DeleteFlow({ item, inUse, busy, close, confirm, error }: {
  item: Item, inUse: boolean, busy: boolean, close: () => void, confirm: () => void, error: string
}) {
  const { t } = useTranslation()
  const dialog = useRef<HTMLDialogElement>(null)
  const archived = inUse && !!item.archivedAt
  const title = t(inUse ? 'error.in_use.title' : 'delete.confirmTitle', { name: nameOf(item) })
  useLayoutEffect(() => {
    const node = dialog.current!
    node.showModal()
    node.querySelector('button')?.focus()
    return () => node.close()
  }, [inUse])
  return <dialog aria-label={title} ref={dialog} onCancel={event => { event.preventDefault(); if (!busy) close() }}>
    <div className="stack">
      <h2>{title}</h2>
      <p>{t(!inUse ? 'delete.confirmBody' : archived ? 'error.in_use.alreadyArchived'
        : 'error.in_use.' + kindOf(item).slice(0, -1))}</p>
      {error && <p role="alert">{error}</p>}
      <button autoFocus disabled={busy} onClick={close}>{t(archived ? 'common.close' : 'common.cancel')}</button>
      {!archived && <button disabled={busy} className={inUse ? 'primary' : 'danger'} onClick={confirm}>
        {t(inUse ? 'error.in_use.archive' : 'common.delete')}
      </button>}
    </div>
  </dialog>
}

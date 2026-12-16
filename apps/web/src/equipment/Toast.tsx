import { createContext, useContext, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation } from 'react-router'
import type { Item } from '../api/equipment'

type Message = { key: string, name: string, undo?: Item }
const ToastContext = createContext<{
  toast?: Message, show: (message?: Message, destination?: string) => void
} | null>(null)

export function Notifications({ children }: { children: ReactNode }) {
  const { pathname } = useLocation()
  const [current, set] = useState<{ path: string, message: Message }>()
  useLayoutEffect(() => {
    window.scrollTo(0, 0)
    set(previous => previous?.path === pathname ? previous : undefined)
  }, [pathname])
  return <ToastContext value={{
    toast: current?.path === pathname ? current.message : undefined,
    show: (message, path = pathname) => set(message ? { message, path } : undefined),
  }}>{children}</ToastContext>
}
export const useToast = () => useContext(ToastContext)!

export function Toast({ undo, busy }: { undo?: (item: Item) => void, busy?: boolean }) {
  const { t } = useTranslation()
  const { toast, show } = useToast()
  const ref = useRef<HTMLDivElement>(null)
  const id = useId()
  const text = toast ? t(toast.key, { name: toast.name, coffee: toast.name }) : ''
  useLayoutEffect(() => {
    if (!toast) return
    const panel = ref.current!
    const previous = document.activeElement
    panel.showPopover?.()
    const doc = document as Document & { ariaNotify?: (message: string) => void }
    doc.ariaNotify?.(text)
    if (toast.undo) doc.ariaNotify?.(t('equipment.actions'))
    return () => {
      if (panel.contains(document.activeElement) && previous instanceof HTMLElement) previous.focus()
    }
  }, [toast])
  if (!toast) return null
  return <div ref={ref} className="toast" id={id} popover="manual" role="region" aria-label={t('equipment.notifications')}>
    <span role="status">{text}</span>
    {toast.undo && undo && <button disabled={busy} onClick={() => undo(toast.undo!)}>{t('archive.undo')}</button>}
    <button className="plain" popoverTarget={id} popoverTargetAction="hide" onClick={() => show()}>{t('common.close')}</button>
  </div>
}

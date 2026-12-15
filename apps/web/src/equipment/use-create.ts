import { useState } from 'react'
import { ApiError } from '../api/client'
import { equipment, type Item } from '../api/equipment'
import { useSession } from '../session/session-context'
import { answer, editing, submit, type Submission } from './create-submission'

export function useCreate(kind: 'grinders' | 'bags', saved: (item: Item) => void) {
  const { api } = useSession()
  const [state, set] = useState<Submission>(editing)
  async function send(body: object) {
    const pending = submit(state, body)
    set(pending)
    let item
    try {
      item = await equipment(api).create(kind, pending.snapshot, pending.key)
    } catch (error) {
      const result = answer(pending, error instanceof Error ? error : new Error())
      set(result)
      if (result.phase === 'editing' && error instanceof ApiError) throw error
      return
    }
    set(answer(pending, item))
    saved(item)
  }
  return { send, frozen: state.phase !== 'editing', retry: state.phase === 'unconfirmed' }
}

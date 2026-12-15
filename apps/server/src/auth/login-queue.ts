import { setTimeout as delay } from 'node:timers/promises'
import { ApiError } from '../http/errors'

// shortcut: global queue, revisit per-client limits for M4 when a flood could delay other households.
export function loginQueue() {
  let tail = Promise.resolve()
  let pending = 0
  return async function enqueue<T>(verify: () => Promise<T>) {
    if (pending >= 21) throw new ApiError('too_many_attempts')
    pending++
    const result = tail.then(verify)
    tail = result.then(() => {}, () => delay(1000)).finally(() => { pending-- })
    return result
  }
}

import { ApiError } from '../api/client'
import { newCreationKey } from '../session/creation-key'
import type { Answers, Detail } from './api'

type Pending = { phase: 'sending' | 'unconfirmed' | 'sessionExpired', opId: string,
  body: Answers & { expectedOpId: string | null } }
export type RatingState = Pending | { phase: 'editing' | 'reload' | 'invalid' } | { phase: 'saved', detail: Detail }

export function ratingSubmission(state: RatingState, answers: Answers, expectedOpId: string | null): Pending {
  if (state.phase === 'unconfirmed' || state.phase === 'sessionExpired') return { ...state,phase: 'sending' }
  if (state.phase !== 'editing' && state.phase !== 'invalid') throw Error('Rating already submitted')
  const { taste,strength,overall } = answers
  return { phase: 'sending',opId: newCreationKey(),body: { taste,strength,overall,expectedOpId } }
}

export function ratingResult(pending: Pending,result: Detail | Error): RatingState {
  if (!(result instanceof Error)) return { phase: 'saved',detail: result }
  if (result instanceof ApiError) {
    if (result.status === 401) return { ...pending,phase: 'sessionExpired' }
    if (result.code === 'rating_changed') return { phase: 'reload' }
    if (result.status < 500) return { phase: 'invalid' }
  }
  return { ...pending,phase: 'unconfirmed' }
}

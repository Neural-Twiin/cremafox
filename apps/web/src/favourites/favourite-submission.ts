import { ApiError } from '../api/client'
import type { FavouriteDetail, Promotion } from './api'

type Current = FavouriteDetail | null
export type Target = { personId: string, shotId: string, bagId: string, screen: 'suggestion' | 'bag' }
export type Pending = Target & { body: { expectedFavouriteId: string | null } }
export type FavouriteState =
  | { phase: 'idle', current: Current, notice?: string }
  | { phase: 'confirming', current: FavouriteDetail, target: Target, notice?: string }
  | { phase: 'sending' | 'sessionExpired' | 'unconfirmed', current: Current, pending: Pending }
  | { phase: 'done', current: FavouriteDetail, toast: { key: string, name: string } }

export function destination(target: Target, person: string) {
  return person === target.personId && target.screen === 'suggestion'
    ? '/shots/'+target.shotId+'/suggestion' : '/bags/'+target.bagId
}

export function resumeFavourite(current: Current, person: string, pending?: Pending): FavouriteState {
  if (pending?.personId === person && current && pending.body.expectedFavouriteId === current.id)
    return { phase: 'confirming', current, target: pending }
  return { phase: 'idle', current }
}

export function favouriteSubmission(state: FavouriteState, action: Target | 'cancel' | 'replace' | 'retry'): FavouriteState {
  const { current } = state
  if (action === 'cancel') return { phase: 'idle', current }
  if (action === 'retry' && state.phase === 'unconfirmed') return { ...state,phase: 'sending' }
  if (action === 'replace' && state.phase === 'confirming') {
    return { phase: 'sending', current, pending: { ...state.target,body: { expectedFavouriteId: state.current.id } } }
  }
  if (typeof action === 'object' && (state.phase === 'idle' || state.phase === 'done')) {
    return current ? { phase: 'confirming', current, target: action }
      : { phase: 'sending', current, pending: { ...action,body: { expectedFavouriteId: null } } }
  }
  throw Error('Unexpected favourite action')
}

export function favouriteResult(state: FavouriteState, result: Promotion | Error): FavouriteState {
  if (state.phase !== 'sending') throw Error('No favourite request')
  if (!(result instanceof Error)) return { phase: 'done',current: result.favourite,
    toast: { key: 'fav.saved', name: result.favourite.coffee.name } }
  if (!(result instanceof ApiError) || result.status >= 500) return { ...state,phase: 'unconfirmed' }
  if (result.status === 401) return { ...state,phase: 'sessionExpired' }
  if (result.code === 'favourite_changed') {
    const { current } = result.details
    if (current === undefined) return { ...state,phase: 'unconfirmed' }
    return current ? { phase: 'confirming',current,target: state.pending,notice: result.messageKey }
      : { phase: 'idle',current:null,notice: result.messageKey }
  }
  if (result.code === 'person_mismatch' || result.code === 'no_active_person') return { phase: 'idle',current: null }
  return { phase: 'idle',current: state.current,
    notice: result.code === 'shot_not_rated' ? result.messageKey : 'error.unexpected' }
}

import { expect,test } from 'vitest'
import { ApiError,NetworkError } from '../src/api/client'
import { destination,favouriteResult,favouriteSubmission,resumeFavourite } from '../src/favourites/favourite-submission'
import { favourite } from './shot-fixture'

const target = { personId: 'a',bagId: 'b',shotId: 'y',screen: 'suggestion' as const }
const start = (current: typeof favourite | null) => favouriteSubmission({ phase: 'idle',current },target)
const first = start(null)
const compare = start(favourite)
const send = favouriteSubmission(compare,'replace')
const fresh = { ...favourite,id: 'new' }

test('AC27 first tap, comparison, cancel, replace and toast', () => {
  expect(first).toMatchObject({ phase: 'sending',pending: { body: { expectedFavouriteId: null } } })
  expect(compare).toEqual({ phase: 'confirming',current: favourite,target })
  expect(favouriteSubmission(compare,'cancel')).toEqual({ phase: 'idle',current: favourite })
  expect(send).toMatchObject({ phase: 'sending',pending: { body: { expectedFavouriteId: favourite.id } } })
  expect(favouriteResult(send,{ changed: true,favourite: fresh,replaced: favourite })).toEqual({
    phase: 'done',current: fresh,toast: { key: 'fav.saved', name: fresh.coffee.name } })
})
test('AC27 changed comparison survives cancel and controls next request', () => {
  for (const current of [null,fresh]) {
    const changed = favouriteResult(send,new ApiError(409,'favourite_changed',undefined,{ current }))
    expect(changed).toMatchObject({ phase: current ? 'confirming' : 'idle',current,notice: 'error.favourite_changed' })
    if (!current) continue
    const idle = favouriteSubmission(changed,'cancel')
    expect(idle).toEqual({ phase: 'idle',current })
    const next = favouriteSubmission(idle,target)
    expect(next).toMatchObject({ phase: 'confirming',current })
    expect(favouriteSubmission(next,'replace')).toMatchObject({ pending: { body: { expectedFavouriteId: current.id } } })
  }
})
test('AC27 uncertain saves retry identical body, unrated refusal', () => {
  for (const error of [new NetworkError(),new Error('timeout'),new ApiError(500,'internal')]) {
    const failed = favouriteResult(send,error)
    expect(failed.phase).toBe('unconfirmed')
    expect(favouriteSubmission(failed,'retry')).toEqual(send)
  }
  expect(favouriteResult(send,new ApiError(422,'shot_not_rated')))
    .toMatchObject({ phase: 'idle',notice: 'error.shot_not_rated' })
})
test('AC27 session waits for selection and reloaded current, never sends on resume', () => {
  for (const state of [send,first]) {
    const expired = favouriteResult(state,new ApiError(401,'unauthenticated'))
    expect(expired).toEqual({ ...state,phase: 'sessionExpired' })
    if (expired.phase !== 'sessionExpired') throw Error()
    expect(expired.pending.personId).toBe('a')
    expect(resumeFavourite(favourite,'a',expired.pending).phase).toBe(state === send ? 'confirming' : 'idle')
    const changed = resumeFavourite(fresh,'a',expired.pending)
    expect(changed.phase).toBe('idle')
    expect(favouriteSubmission(changed,target).phase).toBe('confirming')
    expect(favouriteSubmission(resumeFavourite(null,'a',expired.pending),target)).toEqual(first)
    expect(resumeFavourite(null,'b',expired.pending)).toEqual({ phase: 'idle',current: null })
    expect(destination(expired.pending,'b')).toBe('/bags/b')
    for (const code of ['person_mismatch','no_active_person']) {
      expect(favouriteResult(state,new ApiError(409,code))).toEqual({ phase: 'idle',current: null })
      expect(resumeFavourite(fresh,'a')).toEqual({ phase: 'idle',current: fresh })
    }
  }
})

import { expect,test,vi } from 'vitest'
import { ApiError, NetworkError } from '../src/api/client'
import { ratingResult,ratingSubmission } from '../src/shots/rating-submission'
import { detail } from './shot-fixture'

test('AC30a uncertain and expired retries freeze key and scores, reload on conflict',() => {
  vi.stubGlobal('crypto',{ getRandomValues: crypto.getRandomValues.bind(crypto) })
  try {
    const answers = { taste: 1,strength: 0,overall: 3 }
    const pending = ratingSubmission({ phase: 'editing' },answers,null)
    expect(pending.opId).toMatch(/^[0-9a-f]{32}$/)
    expect(pending.body).toEqual({ ...answers,expectedOpId: null })
    answers.taste = -1
    for (const e of [new NetworkError(),new Error('timeout'),new ApiError(500,'internal'),new ApiError(401,'expired')]) {
      const state = ratingResult(pending,e)
      expect(state.phase).toBe(e instanceof ApiError && e.status === 401 ? 'sessionExpired' : 'unconfirmed')
      expect(ratingSubmission(state,answers,'new')).toEqual(pending)
      expect(pending.body.taste).toBe(1)
    }
    expect(ratingResult(pending,detail)).toEqual({ phase: 'saved',detail })
    expect(ratingResult(pending,new ApiError(409,'rating_changed')).phase).toBe('reload')
    expect(ratingResult(pending,new ApiError(422,'invalid')).phase).toBe('invalid')
  } finally { vi.unstubAllGlobals() }
})

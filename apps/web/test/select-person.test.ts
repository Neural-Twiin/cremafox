import { expect, test, vi } from 'vitest'
import { ApiError, NetworkError } from '../src/api/client'
import { selectPerson } from '../src/session/select-person'

const current = { activePersonId: 'A', selectionRevision: 4, household: { name: 'Home' } }
const expired = new ApiError(401, 'unauthenticated')
const conflict = new ApiError(409, 'selection_changed')

test('P16 sends the expected revision and adopts the returned revision', async () => {
  const select = vi.fn().mockResolvedValue(current)
  const session = vi.fn()
  expect(await selectPerson({ select, session }, 'A', 3)).toEqual({ kind: 'selected', revision: 4 })
  expect(select).toHaveBeenCalledWith('A', 3)
  expect(session).not.toHaveBeenCalled()
})

test.each([[expired, 'unauthorized'], [new ApiError(404, 'not_found'), 'notFound']] as const)(
  'P16 %s needs no read', async (error, kind) => {
    const session = vi.fn()
    expect(await selectPerson({ select: vi.fn().mockRejectedValue(error), session }, 'A', 0)).toEqual({ kind })
    expect(session).not.toHaveBeenCalled()
  })

test.each([[new NetworkError(), true], [new ApiError(500, 'internal'), true], [conflict, false]] as const)(
  'P16 reconciles %s and retries only the read', async (error, uncertain) => {
    const select = vi.fn().mockRejectedValue(error)
    const session = vi.fn().mockRejectedValueOnce(new NetworkError()).mockResolvedValue(current)
    const result = await selectPerson({ select, session }, 'B', 1)
    expect(result.kind).toBe('readFailed')
    if (result.kind !== 'readFailed') throw new Error(result.kind)
    expect(await result.retry()).toEqual({ kind: 'notSelected', revision: 4, activePersonId: 'A', uncertain })
    expect(select).toHaveBeenCalledTimes(1)
    expect(await selectPerson({ select, session }, 'A', 1)).toEqual({ kind: 'selected', revision: 4 })
    session.mockRejectedValueOnce(expired)
    expect(await selectPerson({ select, session }, 'A', 1)).toEqual({ kind: 'unauthorized' })
  })

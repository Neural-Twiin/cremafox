import { expect, test } from 'vitest'
import { editDiff } from '../src/equipment/edit-diff'
import { draftFor, editModel } from '../src/equipment/form-models'
import type { GrinderRow } from '../src/api/equipment'

test('AC11 typed edits in form order, clearing and noChanges without a request', () => {
  const row: GrinderRow = { name: 'Mill', finerIs: 'lower', stepSize: 1, minSetting: 0, maxSetting: null,
    version: 1, id: 'a', createdAt: '', updatedAt: '', archivedAt: null, hasShots: false }
  const loaded = draftFor('grinders', 'en', row)
  const draft = { ...loaded }
  const unchanged = () => expect(editModel(row, loaded, draft)).toEqual({ type: 'noChanges' })
  unchanged()
  draft.name = 'Other'
  draft.name = 'Mill'
  unchanged()
  draft.name = ' Mill '
  unchanged()
  draft.name = ' New '
  draft.minSetting = ''
  expect(editDiff(loaded, draft, ['minSetting', 'name'])).toEqual([
    { field: 'minSetting', value: '' }, { field: 'name', value: ' New ' },
  ])
  expect(editModel(row, loaded, draft)).toEqual({ type: 'save', changes: { minSetting: null, name: 'New' } })
})

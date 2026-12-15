import { expect, test } from 'vitest'
import { get, remove } from '../../src/persistence/repositories/equipment'
import { createSetupDb, logicalDump, seed } from '../fixtures/db'
import { household, coffee, grinder, bag, id } from '../fixtures/entities'

test('AC4 equipment use checks include references by anyone, reads require ownership', () => {
  const db = createSetupDb()
  seed(db)
  const before = logicalDump(db.$client)
  for (const [kind, record] of [['grinder', grinder], ['bag', bag], ['coffee', coffee]] as const) {
    expect(() => get(db, id(), kind, record.id)).toThrow()
    expect(() => db.transaction(() => remove(db, kind, get(db, household.id, kind, record.id)),
      { behavior: 'immediate' })).toThrow('in_use')
    expect(logicalDump(db.$client)).toEqual(before)
  }
})

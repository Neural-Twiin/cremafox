import { readdirSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test } from 'vitest'
import { startup } from '../../src/persistence/startup'
import { history } from '../../src/persistence/inspect'
import { withReader } from '../../src/persistence/open'
import { createSetupDb, logicalDump, prod, seed, tempDir } from '../fixtures/db'

test('AC10 real schema 1 upgrade saves the original and preserves all rows with an empty key ledger', () => {
  const dir = tempDir()
  const old = createSetupDb(dir, prod.slice(0, 1))
  seed(old)
  const original = logicalDump(old.$client)
  old.$client.close()
  const db = startup(dir, prod.slice(0, 2), { log() {} })!.$client
  try {
    const files = readdirSync(join(dir, 'backups'))
    expect(files).toEqual([expect.stringMatching(/^crema-schema1-before-0\.1\.0-\d{8}T\d{9}Z\.sqlite$/)])
    expect(withReader(join(dir, 'backups', files[0]!), logicalDump)).toEqual(original)
    expect(history(db)).toHaveLength(2)
    expect(db.prepare('select * from creation_keys').all()).toEqual([])
    const rows = logicalDump(db).rows
    for (const table of original.rows) expect(rows).toContainEqual(expect.arrayContaining(table))
  } finally { db.close() }
})

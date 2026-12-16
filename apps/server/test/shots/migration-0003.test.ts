import { expect, test } from 'vitest'
import { startup } from '../../src/persistence/startup'
import { createSetupDb, prod, seed, tempDir } from '../fixtures/db'
import { shot } from '../fixtures/entities'

test('AC25 schema 2 preserves tied shots, backfills insertion order and legacy rating keys', () => {
  const dir = tempDir()
  const old = createSetupDb(dir, prod.slice(0,2))
  seed(old)
  const id = '00000000000000000000000000'
  old.$client.prepare(`INSERT INTO shots SELECT ?,created_at,person_id,bag_id,grinder_id,grind,dose_g,
    yield_g,time_s,note FROM shots`).run(id)
  const rows = old.$client.prepare('SELECT * FROM shots ORDER BY id').all() as object[]
  const rating = old.$client.prepare('SELECT * FROM ratings').get() as object
  old.$client.close()
  const db = startup(dir,prod,{ log() {} })!.$client
  try {
    expect(db.prepare('SELECT * FROM shots ORDER BY seq').all()).toEqual(rows.map((r,i) =>
      ({ ...r, creation_key: null, seq: i+1 })))
    expect(db.prepare('SELECT * FROM ratings').all()).toEqual([{ ...rating, op_id: 'legacy' + shot.id }])
  } finally { db.close() }
})

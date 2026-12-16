import { expect,test } from 'vitest'
import { answers } from '../shots/fixture'
import { path,setup } from './fixture'

test('AC12 only promotion writes favourites across rating, edits, archive and unarchive',async () => {
  const f = await setup()
  const s = await f.rated()
  await f.promote(s.id)
  const bag = await f.ok('bags',{ newCoffee: { name: 'Other',roaster: 'R' } })
  await f.promote((await f.rated({ bagId: bag.id })).id)
  const b = await f.profile('B')
  const shot = await b.ok('shots',f.body)
  await b.ok('shots/'+shot.id+'/rating',answers,'PUT')
  await b.ok(path(shot.id),{ expectedFavouriteId: null },'PUT')
  const before = f.favs()
  async function unchanged<T>(op: Promise<T>) {
    const result = await op
    expect(f.favs()).toEqual(before)
    return result
  }
  const y = await unchanged(f.log())
  const rated = await unchanged(f.rate(y.id))
  for (const row of [rated,s]) {
    const again = await unchanged(f.rate(row.id,{ expectedOpId: row.rating.opId,taste: 0 }))
    expect(again.suggestion.reasonKey).not.toBe(row.suggestion.reasonKey)
  }
  await unchanged(f.edit(f.c,{ name: 'Updated' }))
  await unchanged(f.edit(f.b,{ openedDate: '2026-01-01',roastDate: '2025-12-31' }))
  await unchanged(f.edit(f.g,{ maxSetting: 10,stepSize: 0.5,finerIs: 'lower' }))
  for (const resource of [f.g,f.b,f.c]) {
    await unchanged(f.archive(resource))
    await unchanged(f.archive(resource,true))
  }
})

import { expect,test } from 'vitest'
import { answers } from '../shots/fixture'
import { path,setup } from './fixture'

test('AC17 lists, history, shot detail and new bags are personal across profiles',async () => {
  const f = await setup()
  const { favourite } = await f.promote((await f.rated()).id)
  const before = f.favs()
  const b = await f.profile('B')
  expect(await b.ok('favourites')).toEqual([])
  expect(await b.ok('favourites/history?coffeeId='+f.coffee)).toEqual({ active: null,earlier: [] })
  const shot = await b.ok('shots',f.body)
  expect((await b.ok('shots/'+shot.id)).coffeeFavourite).toBeNull()
  await b.ok('shots/'+shot.id+'/rating',answers,'PUT')
  const next = 'next-shot?bagId='+(await f.fresh()).id
  expect((await b.ok(next)).source).toBe('empty')
  const other = await b.ok(path(shot.id),{ expectedFavouriteId: null },'PUT')
  expect(await b.ok('favourites')).toEqual([other.favourite])
  expect(f.favs().filter(row => row.personId === f.id)).toEqual(before)
  expect(await f.active()).toEqual([favourite])
  expect(await f.history()).toEqual({ active: favourite,earlier: [] })
  expect((await f.ok(next)).fromShot.id).toBe(favourite.shotId)
})

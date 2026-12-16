import { expect,test } from 'vitest'
import { failure } from '../fixtures/api'
import { id } from '../fixtures/entities'
import { setup } from './fixture'

test('AC14 exact active details in descending order including archived records', async () => {
  const f = await setup()
  const s = await f.rated()
  const { favourite } = await f.promote(s.id)
  const bag = await f.ok('bags',{ newCoffee: { name: 'Other',roaster: 'R' } })
  f.advance()
  const second = await f.promote((await f.rated({ bagId: bag.id })).id)
  await f.archive(f.c)
  await f.archive(f.g)
  const { grinder,coffee } = favourite
  const active = await f.active()
  expect(active.map((r: typeof favourite) => r.id)).toEqual([second.favourite.id,favourite.id])
  const { bagId,grinderId,grind,doseG,yieldG,timeS,createdAt } = s
  expect(active[1]).toEqual({ id: favourite.id,coffeeId: f.coffee,shotId: s.id,activeFrom: createdAt,replacedAt: null,
    shot: { id: s.id,bagId,grinderId,grind,doseG,yieldG,timeS,createdAt },
    grinder: { id: grinderId,name: grinder.name,stepSize: grinder.stepSize,archivedAt: expect.any(String) },
    coffee: { id: f.coffee,roaster: coffee.roaster,name: coffee.name,archivedAt: expect.any(String) } })
  expect(await f.ok('favourites?coffeeId='+f.coffee)).toEqual([active[1]])
  expect(await f.ok('favourites?coffeeId='+id())).toEqual([])
})

test('AC15 three-way frozen tie, empty, missing, malformed and unknown coffee', async () => {
  const f = await setup()
  expect(await f.history()).toEqual({ active: null,earlier: [] })
  const first = await f.promote((await f.rated()).id)
  const second = await f.promote((await f.rated()).id,first.favourite.id)
  const third = await f.promote((await f.rated()).id,second.favourite.id)
  expect(await f.history()).toEqual({ active: third.favourite, earlier: [third.replaced,second.replaced] })
  for (const path of ['favourites','favourites/history'])
    await failure(await f.send(path+'?coffeeId=bad'),422,'validation_failed',{ issues: [{ field: 'coffeeId',code: 'invalid_type' }] })
  await failure(await f.send('favourites/history'),422,'validation_failed',{ issues: [{ field: 'coffeeId',code: 'required' }] })
  await failure(await f.send('favourites/history?coffeeId='+id()),404,'not_found')
})

test('AC16 detail, rating, re-rating and replay include current, list keys unchanged',async () => {
  const f = await setup()
  const s = await f.rated()
  expect(s.coffeeFavourite).toBeNull()
  const { favourite } = await f.promote(s.id)
  const another = await f.rated()
  const updates = { expectedOpId: another.rating.opId,taste: 1 }
  const changed = await f.rate(another.id,updates)
  for (const row of [another,changed,await f.rate(another.id,updates,changed.rating.opId),await f.ok('shots/'+s.id)])
    expect(row.coffeeFavourite).toEqual(favourite)
  const keys = 'bag bagId createdAt doseG grind grinder grinderId id isNewestOnBag note rating suggestion timeS yieldG'.split(' ')
  for (const row of await f.list()) expect(Object.keys(row).sort()).toEqual(keys)
})

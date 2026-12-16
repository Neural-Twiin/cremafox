import { expect,test } from 'vitest'
import { failure } from '../fixtures/api'
import { setup } from './fixture'

test('AC18 recorded recipe beats empty, same bag beats favourite, no suggestion leakage',async () => {
  const f = await setup()
  await f.ok('me',{ targetTimeMinS: 28,targetTimeMaxS: 35 },'PATCH')
  const s = await f.rated({ doseG: 18.5,yieldG: 36.7,timeS: 27,note: 'private' })
  expect(s.suggestion).toMatchObject({ variable: 'grind',from: 12,to: 13 })
  const { favourite } = await f.promote(s.id)
  const y = await f.nextBag()
  expect(y).toMatchObject({ source: 'favourite',fromShot: { id: s.id,createdAt: s.createdAt },
    favourite: { id: favourite.id,shotId: s.id,activeFrom: favourite.activeFrom },
    suggestion: null,changed: null,flags: [],recipe: { grinderId: s.grinderId,grind: 12,doseG: 18.5,yieldG: 36.7 } })
  expect(JSON.stringify(y)).not.toMatch(/timeS|note/)
  const other = await f.ok('bags',{ newCoffee: { name: 'Other',roaster: 'R' } })
  const empty = await f.ok('next-shot?bagId='+other.id)
  expect(empty).toMatchObject({ source: 'empty',favourite: null })
  const own = await f.log({ bagId: y.bag.id })
  const next = () => f.ok('next-shot?bagId='+y.bag.id)
  const u = await next()
  expect(u).toMatchObject({ source: 'unrated',favourite: null })
  await f.rate(own.id)
  const z = await f.rated({ bagId: (await f.fresh()).id })
  await f.promote(z.id,favourite.id)
  const same = await next(), fresh = await f.nextBag()
  expect(same).toMatchObject({ source: 'suggestion',fromShot: { id: own.id },favourite: null })
  expect(fresh).toMatchObject({ source: 'favourite',fromShot: { id: z.id } })
  for (const data of [empty,y,u,same,fresh])
    expect(data.activeGrinders.map((g: { id: string }) => g.id)).toContain(data.recipe.grinderId)
})

test('AC19 X16 max and min flag recorded grind and require correction',async () => {
  const f = await setup()
  const b = await f.profile('B')
  const s = await f.rated()
  await f.promote(s.id)
  expect((await f.rated({ bagId: (await f.fresh()).id })).suggestion.variable).toBe('grind')
  const before = f.snapshot()
  await b.edit(f.g,{ maxSetting: 10 })
  expect(f.snapshot()).toEqual(before)
  const next = await f.nextBag()
  expect(next).toMatchObject({ source: 'favourite',recipe: { grinderId: s.grinderId,grind: 12 },
    flags: [{ kind: 'grind_out_of_range',value: 12,min: null,max: 10 }] })
  const data = { ...f.body,bagId: next.bag.id }
  await failure(await f.send('shots',data),422,'validation_failed',
    { issues: [{ field: 'grind',code: 'grind_out_of_range',min: null,max: 10 }] })
  expect((await f.send('shots',{ ...data,grind: 10 })).status).toBe(201)
  await b.edit(f.g,{ maxSetting: null,minSetting: 13 })
  expect(await f.nextBag()).toMatchObject({ source: 'favourite',recipe: { grind: 12 },
    flags: [{ kind: 'grind_out_of_range',value: 12,min: 13,max: null }] })
})

test('AC20 X16 no substitute default, no active grinder, restored grinder',async () => {
  const f = await setup()
  const b = await f.profile('B')
  const s = await f.rated()
  await f.promote(s.id)
  const h = await b.ok('grinders',{ name: 'H',finerIs: 'lower' })
  const before = f.snapshot()
  await b.archive(f.g)
  expect(f.snapshot()).toEqual(before)
  for (const activeGrinders of [[{ id: h.id }],[]]) {
    if (!activeGrinders.length) await b.archive('grinders/'+h.id)
    expect(await f.nextBag()).toMatchObject({ activeGrinders,source: 'favourite',
      recipe: { grinderId: null,grind: null,doseG: 18,yieldG: 36 },
      flags: [{ kind: 'grinder_archived',previousGrind: 12,grinderName: 'Mill' }] })
  }
  await b.archive(f.g,true)
  expect(await f.nextBag()).toMatchObject({ recipe: { grinderId: s.grinderId },flags: [] })
})

test('AC21 archived coffee retains favourite, archived records can be promoted',async () => {
  const f = await setup()
  const s = await f.rated(), y = await f.rated()
  const { favourite } = await f.promote(s.id)
  const before = f.favs()
  await f.archive(f.c)
  expect(f.favs()).toEqual(before)
  expect((await f.active())[0].id).toBe(favourite.id)
  expect((await f.next()).bag.available).toBe(false)
  await f.archive(f.g)
  await f.archive(f.b)
  await f.promote(y.id,favourite.id)
  await f.archive(f.c,true)
  expect(await f.nextBag()).toMatchObject({ source: 'favourite',fromShot: { id: y.id } })
})

import { expect, test } from 'vitest'
import { eq } from 'drizzle-orm'
import { shots } from '../../src/persistence/schema'
import { id } from '../fixtures/entities'
import { failure } from '../fixtures/api'
import { names, otherHousehold } from '../equipment/fixture'
import { fixture, key } from './fixture'

test('AC15 AC16 prefill sources, re-rate A after B, insertion wins frozen timestamp ties', async () => {
  const f = await fixture()
  const { grinderId,bagId } = f.body
  expect(await f.next()).toMatchObject({ source: 'empty',bag: { version: 1,available: true },
    recipe: { grinderId,grind: null,doseG: null,yieldG: null },activeGrinders: [{ id: grinderId }] })
  await f.ok('grinders',{ name: 'Other',finerIs: 'lower' })
  expect((await f.next()).recipe.grinderId).toBeNull()
  const a = await f.log()
  const other = await f.ok('bags',{ newCoffee: { roaster: 'R',name: 'Other' } })
  expect((await f.ok('next-shot?bagId='+other.id)).recipe.grinderId).toBe(grinderId)
  const b = await f.log({ grind: 20,timeS: 27 })
  const small = '00000000000000000000000000'
  f.db.update(shots).set({ id: small }).where(eq(shots.id,b.id)).run()
  const recipe = { grinderId,grind: 20,doseG: 18,yieldG: 36 }
  expect((await f.next()).recipe).toEqual(recipe)
  expect(await f.next()).toMatchObject({ source: 'unrated',changed: null })
  const first = await f.rate(a.id)
  await f.rate(small)
  for (const again of [false,true]) {
    if (again) await f.rate(a.id,{ taste: 1,expectedOpId: first.rating.opId })
    expect(await f.list()).toMatchObject([{ id: small,isNewestOnBag: true },{ id: a.id,isNewestOnBag: false }])
    expect((await f.ok('shots/'+small)).isNewestOnBag).toBe(true)
    expect((await f.ok('open-bags'))[0].lastShot.id).toBe(small)
    expect(await f.next()).toMatchObject({ source: 'suggestion',fromShot: { id: small },
      recipe: { ...recipe,yieldG: 38 },changed: { variable: 'yield',from: 36 } })
  }
  await f.edit(f.g,{ finerIs: 'lower' })
  expect((await f.next()).recipe.yieldG).toBe(38)
  await f.rate((await f.log()).id,{ taste: 0 })
  expect(await f.next()).toMatchObject({ recipe: { ...recipe,grind: 12 },changed: null,source: 'suggestion' })
  await failure(await f.send('next-shot?bagId='+id()),404,'not_found',{ which: 'bag' })
  for (const path of ['shots','shots?bagId=bad','next-shot']) expect((await f.send(path)).status).toBe(422)
  expect((await f.next()).bag.id).toBe(bagId)
})

test('AC17 AC17a AC17b AC19 bounds, direction reversal, stale direction on save and archive preserve history',async () => {
  const f = await fixture()
  const b = await f.profile('B')
  const op = key()
  const shot = await f.ok('shots',f.body,'POST',op)
  await f.rate(shot.id)
  const before = f.rows()
  const range = { kind: 'grind_out_of_range',value: 13,min: null,max: 10 }
  await b.edit(f.g,{ maxSetting: 10 })
  expect(await f.next()).toMatchObject({ recipe: { grind: 13 },changed: { variable: 'grind',from: 12 },
    flags: [range],activeGrinders: [{ id: f.body.grinderId,maxSetting: 10 }] })
  await failure(await f.send('shots',{ ...f.body,grind: 13 }),422,'validation_failed',
    { issues: [{ field: 'grind',code: range.kind,min: null,max: 10 }] })
  await b.edit(f.g,{ maxSetting: null,finerIs: 'lower' })
  const direction = { kind: 'grind_direction_changed',from: 12,to: 13 }
  const body = { ...f.body,grind: 13,appliedFinerIs: 'higher' }
  const rejected = await f.send('shots',body)
  expect(rejected.status).toBe(409)
  expect(await rejected.json()).toEqual({ error: { code: 'grinder_direction_changed',
    messageKey: 'shot.directionChangedOnForm',details: { finerIs: 'lower' } } })
  await failure(await f.send('shots',{ ...body,bagVersion: 2 }),409,'stale_version',{ currentVersion: 1 })
  expect(await f.ok('shots',body,'POST',op)).toEqual(shot)
  for (const [min,max] of [[null,null],[null,12],[null,11],[13,null]] as const) {
    await b.edit(f.g,{ minSetting: min,maxSetting: max })
    expect(await f.next()).toMatchObject({ recipe: { grind: 12 },changed: null,flags: max === 11 || min === 13
      ? [direction,{ ...range,min,max,value: 12 }] : [direction] })
  }
  for (const previousGrind of [12,13]) {
    if (previousGrind === 13) {
      await b.edit(f.g,{ finerIs: 'higher',minSetting: null })
      expect((await f.next()).recipe.grind).toBe(13)
    }
    await b.archive(f.g)
    expect(await f.next()).toMatchObject({ activeGrinders: [],changed: null,
      recipe: { grinderId: null,grind: null,doseG: 18,yieldG: 36 },
      flags: [{ kind: 'grinder_archived',previousGrind,grinderName: 'Mill' }] })
    expect(f.rows()).toEqual(before)
    await b.archive(f.g,true)
  }
  await b.edit(f.g,{ finerIs: 'lower' })
  expect((await f.send('shots',{ ...body,appliedFinerIs: 'lower' })).status).toBe(201)
  expect((await f.send('shots',{ ...body,appliedFinerIs: undefined })).status).toBe(201)
  await b.edit(f.g,{ maxSetting: 10 })
  expect((await f.send('shots',{ ...f.body,grind: 10 })).status).toBe(201)
})

test('AC21 foreign and unknown bags are indistinguishable on prefill and creation',async () => {
  const f = await fixture()
  const cookie = await f.signIn(otherHousehold(f.db))
  const response = await f.request('/api/bags',cookie,{ newCoffee: names },{ 'Idempotency-Key': key() })
  expect(response.status).toBe(201)
  for (const bagId of [(await response.json()).id,id()]) {
    await failure(await f.send('next-shot?bagId='+bagId),404,'not_found',{ which: 'bag' })
    await failure(await f.send('shots',{ ...f.body,bagId }),404,'not_found',{ which: 'bag' })
  }
  expect(f.rows().shots).toHaveLength(0)
})

test.each(['bounds','grinder','bag','coffee'])('AC18 AC20 AC21 rate and re-rate after %s changes',async which => {
  const f = await fixture()
  const b = await f.profile('B')
  const shot = await f.log()
  if (which === 'bounds') await b.edit(f.g,{ maxSetting: 10 })
  else await b.archive(which === 'grinder' ? f.g : which === 'bag' ? f.b : f.c)
  let expectedOpId = null
  for (const pass of [1,2]) {
    if (pass === 2 && which === 'bounds') await b.edit(f.g,{ maxSetting: 11 })
    const result = await f.rate(shot.id,{ expectedOpId })
    expectedOpId = result.rating.opId
    expect(result.suggestion).toMatchObject({ kind: 'keep',reasonKey: which === 'bounds'
      ? 'grinder_out_of_range' : which === 'grinder' ? 'grinder_archived' : 'bag_archived' })
    expect((await f.next()).bag.available).toBe(which === 'bounds' || which === 'grinder')
    if (which === 'bounds') expect((await f.next()).flags[0].value).toBe(12)
  }
})

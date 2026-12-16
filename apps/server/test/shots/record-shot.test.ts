import { expect, test } from 'vitest'
import { failure } from '../fixtures/api'
import { createdAt, id } from '../fixtures/entities'
import { selection, names, v1 } from '../equipment/fixture'
import { fixture, key } from './fixture'

test('AC1 exact shot and unrated detail',async () => {
  const f = await fixture()
  const values = { grind: 12,doseG: 18.5,yieldG: 36.7,timeS: 27.5 }
  const r = await f.send('shots',{ ...f.body,...values })
  expect(r.status).toBe(201)
  const shot = await r.json()
  expect(shot).toEqual({ ...values,note: null,bagId: f.body.bagId,grinderId: f.body.grinderId,id: shot.id,createdAt })
  expect(f.rows().shots).toMatchObject([{ ...shot, personId: f.id }])
  expect(await f.ok('shots/'+shot.id)).toMatchObject({ ...shot,rating: null,suggestion: null,isNewestOnBag: true })
})

test('AC2 guard, request hygiene and active person precede creation',async () => {
  const f = await fixture()
  const headers = { 'X-Crema-Person': f.id, 'Idempotency-Key': key() }
  const post = (cookie: string, changes = {}, body: unknown = f.body) =>
    f.request('/api/shots',cookie,body,{ ...headers,...changes })
  await failure(await post(''),401,'unauthenticated')
  await failure(await post(f.cookie,{ 'Content-Type': 'text/plain' }),415,'unsupported_media_type')
  await failure(await post(f.cookie,{}, { ...f.body,note: 'x'.repeat(16384) }),413,'payload_too_large')
  await failure(await post(f.cookie,{},[]),400,'invalid_json')
  await failure(await post(f.cookie,{ 'X-Crema-Person': 'x' }),400,'person_required')
  await failure(await post(await f.signIn()),409,'no_active_person')
  await failure(await post(f.cookie,{ 'X-Crema-Person': id() }),409,'person_mismatch',{ activePersonId: f.id })
  expect(f.rows().shots).toHaveLength(0)
})

test('AC2 AC3 AC4 AC5 AC8 precedence, stale coffee and dates, archive combinations, current limits and deletion',async () => {
  const { send, body, rows, ok, b, g, c, edit, archive, log } = await fixture()
  async function fails(changes: object,status: number,code: string,details: object) {
    const before = rows()
    await failure(await send('shots',{ ...body,...changes }),status,code,details)
    expect(rows()).toEqual(before)
  }
  for (const which of ['bag','grinder']) await fails({ [which+'Id']: id() },404,'not_found',{ which })
  await archive(g)
  await fails({},422,'archived_equipment',{ which: 'grinder' })
  await archive(g,true)
  await archive(b)
  await fails({},422,'archived_equipment',{ which: 'bag',coffeeArchived: false })
  await archive(c)
  await fails({},422,'archived_equipment',{ which: 'bag',coffeeArchived: true })
  await archive(b,true)
  await fails({ bagVersion: 3 },422,'archived_equipment',{ which: 'bag',coffeeArchived: true })
  await archive(c,true)
  await edit(g,{ maxSetting: 10 })
  await fails({ bagVersion: 3 },422,'validation_failed',{ issues: [
    { field: 'grind',code: 'grind_out_of_range',min: null,max: 10 }] })
  expect((await log({ bagVersion: 3, grind: 10 })).grind).toBe(10)
  const other = { ...names,name: 'New' }
  const empty = await ok('bags',{ newCoffee: other })
  const path = 'bags/'+empty.id
  const fresh = { bagId: empty.id,grind: 10 }
  await edit(path,selection((await ok(b)).coffee.id))
  await fails(fresh,409,'stale_version',{ currentVersion: 2 })
  const shot = await log({ ...fresh,bagVersion: 2 })
  expect((await ok('shots/'+shot.id)).bag.coffee.name).toBe(names.name)
  await edit(path,{ openedDate: '2026-01-01' })
  await fails({ ...fresh,bagVersion: 2 },409,'stale_version',{ currentVersion: 3 })
  const unused = await ok('bags',selection(empty.coffee.id,other))
  const mill = await ok('grinders',{ name: 'Other',finerIs: 'lower' })
  await ok('bags/'+unused.id,v1,'DELETE')
  await ok('grinders/'+mill.id,v1,'DELETE')
  await fails({ bagId: unused.id },404,'not_found',{ which: 'bag' })
  await fails({ grinderId: mill.id },404,'not_found',{ which: 'grinder' })
})

test('AC5 AC6 AC7 shape precedes replay, recipe follows it, concurrent create and per-person keys',async () => {
  const { body, send, archive, b, rows, profile } = await fixture()
  const op = key()
  const post = (changes: object,k = op) => send('shots',{ ...body,...changes },'POST',k)
  for (const k of ['', 'x'.repeat(7), 'x'.repeat(65)]) await failure(await post({},k),400,'idempotency_key_required')
  for (const [field,value,code] of [['doseG',31,'out_of_range'],['doseG',18.55,'too_many_decimals'],
    ['note','🦊'.repeat(501),'too_long']] as const)
    await failure(await post({ [field]: value }),422,'validation_failed',{ issues: [{ field,code }] })
  expect(rows().shots).toHaveLength(0)
  const replies = await Promise.all([post({ note: undefined }),post({ note: undefined })])
  expect(replies.map(r => r.status).sort()).toEqual([200,201])
  const shot = await replies[0]!.json()
  expect(await replies[1]!.json()).toEqual(shot)
  expect(shot.note).toBeNull()
  for (const k of [op,key()]) for (const [field,value,code = 'invalid_type'] of [
    ['foo',1,'unknown_field'],['personId',id(),'unknown_field'],['createdAt',createdAt,'unknown_field'],
    ['bagVersion',0],['bagVersion',-1],['bagVersion',1.5],['doseG','18,5'],['grinderId','x'],
    ['appliedFinerIs',null],['appliedFinerIs','sideways'],['timeS',undefined,'required']] as const)
    await failure(await post({ [field]: value },k),422,'validation_failed',{ issues: [{ field,code }] })
  for (const change of [{},{ doseG: 99 }]) {
    const replay = await post(change)
    expect(replay.status).toBe(200)
    expect(await replay.json()).toEqual(shot)
  }
  expect(rows().shots).toHaveLength(1)
  const other = await profile('B')
  expect((await other.send('shots',body,'POST',op)).status).toBe(201)
  await archive(b)
  const replay = await post({})
  expect(replay.status).toBe(200)
  expect(await replay.json()).toEqual(shot)
  expect(rows().shots.map(s => s.personId)).toContain(other.id)
  expect(rows().shots).toHaveLength(2)
})

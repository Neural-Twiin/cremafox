import { expect, test } from 'vitest'
import { eq } from 'drizzle-orm'
import { open } from '../../src/persistence/open'
import { favourites } from '../../src/persistence/schema'
import { failure } from '../fixtures/api'
import { id, createdAt } from '../fixtures/entities'
import { path, setup } from './fixture'

test('AC1 poor first favourite never closes a row', async () => {
  const f = await setup({ afterFavouriteClose: () => { throw Error('first favourite closed a row') } })
  const s = await f.rated({}, { taste: -2, strength: -1, overall: 1 })
  const r = await f.put(s.id)
  expect(r.status).toBe(200)
  const result = await r.json()
  expect(result).toMatchObject({ changed: true, replaced: null, favourite: { shotId: s.id,
    coffeeId: f.coffee, activeFrom: createdAt, replacedAt: null } })
  expect(f.favs()).toHaveLength(1)
  expect(await f.active()).toEqual([result.favourite])
})

test('AC2 replacement on another bag preserves history', async () => {
  const f = await setup()
  const { favourite } = await f.promote((await f.rated()).id)
  const [row] = f.favs()
  const at = f.advance()
  const s = await f.rated({ bagId: (await f.fresh()).id })
  const r = await f.promote(s.id, favourite.id)
  expect(r).toMatchObject({ changed: true, favourite: { activeFrom: at, replacedAt: null, shotId: s.id },
    replaced: { ...favourite, replacedAt: at } })
  expect(f.favs()[0]).toEqual({ ...row, replacedAt: at })
  expect(await f.history()).toEqual({ active: r.favourite, earlier: [r.replaced] })
})

test('AC3 unrated before stale, AC4 foreign or unknown before rating', async () => {
  const f = await setup()
  const s = await f.log()
  const rated = await f.rated()
  await failure(await f.put(s.id),422,'shot_not_rated')
  expect(f.favs()).toEqual([])
  const { favourite } = await f.promote(rated.id)
  const before = f.favs()
  for (const expected of [id(),favourite.id]) await failure(await f.put(s.id,expected),422,'shot_not_rated')
  const b = await f.profile('B')
  for (const shot of [rated.id,s.id,id(),'invalid'])
    await failure(await b.send(path(shot),{ expectedFavouriteId: null },'PUT'),404,'not_found')
  expect(f.favs()).toEqual(before)
})

test('AC5 coffee B active and earlier rows unchanged, reject coffeeId', async () => {
  const f = await setup()
  const bag = await f.ok('bags',{ newCoffee: { name: 'Other', roaster: 'Roaster' } })
  const other = async () => (await f.rated({ bagId: bag.id })).id
  const g = await f.promote(await other())
  await f.promote(await other(),g.favourite.id)
  const first = await f.promote((await f.rated()).id)
  const before = f.favs()
  const s = await f.rated()
  for (const extra of [{},{ expectedFavouriteId: first.favourite.id }])
    await failure(await f.send(path(s.id),{ coffeeId: bag.coffee.id,...extra },'PUT'),422,'validation_failed',
      { issues: [{ field: 'coffeeId',code: 'unknown_field' }] })
  expect(f.favs()).toEqual(before)
  const result = await f.promote(s.id,first.favourite.id)
  expect(result.favourite.coffeeId).toBe(f.coffee)
  expect(result.replaced.id).toBe(first.favourite.id)
  expect(f.favs().filter(r => r.coffeeId === bag.coffee.id)).toEqual(before.slice(0,2))
})

test('AC6 stale expectations, AC7 identical retry, already active, ABA', async () => {
  const f = await setup()
  const x = await f.rated(), y = await f.rated()
  await failure(await f.put(x.id,id()),409,'favourite_changed',{ current: null })
  const first = (await f.promote(x.id)).favourite
  const second = (await f.promote(y.id,first.id)).favourite
  const before = f.favs()
  for (const expected of [first.id,second.id,null,id()]) {
    expect(await f.promote(y.id,expected)).toEqual({ changed: false, favourite: second, replaced: null })
    if (expected !== second.id) await failure(await f.put(x.id,expected),409,'favourite_changed',{ current: second })
    expect(f.favs()).toEqual(before)
  }
  const third = (await f.promote(x.id,second.id)).favourite
  expect(third.id).not.toBe(first.id)
  const after = f.favs()
  await failure(await f.put(y.id,first.id),409,'favourite_changed',{ current: third })
  expect(f.favs()).toEqual(after)
})

test.each([true,false])('AC8 competing promotions, same shot %s', async same => {
  const f = await setup()
  const { favourite } = await f.promote((await f.rated()).id)
  const x = await f.rated(), y = same ? x : await f.rated()
  const replies = await Promise.all([f.put(x.id,favourite.id),f.put(y.id,favourite.id)])
  expect(replies.map(r => r.status).sort()).toEqual([200,same ? 200 : 409])
  const results = await Promise.all(replies.map(r => r.json()))
  expect(results.filter(r => r.changed)).toHaveLength(1)
  expect(results.some(r => r.changed === false)).toBe(same)
  expect(f.favs()).toHaveLength(2)
  expect(f.favs().filter(r => !r.replacedAt)).toHaveLength(1)
})

test.each(['hook','trigger'])('AC9 rollback and retry after %s failure', async fault => {
  let armed = fault === 'hook', closed: string | null | undefined
  const f = await setup({ afterFavouriteClose(db,key) {
    closed = db.select().from(favourites).where(eq(favourites.id,key)).get()?.replacedAt
    if (armed) throw Error('injected')
  } })
  const first = await f.promote((await f.rated()).id)
  const y = await f.rated()
  const before = f.favs()
  if (!armed) f.db.$client.exec("CREATE TEMP TRIGGER fail BEFORE INSERT ON favourites BEGIN SELECT RAISE(ABORT,'injected'); END")
  await failure(await f.put(y.id,first.favourite.id),500,'internal')
  expect(closed).toBe(createdAt)
  expect(f.favs()).toEqual(before)
  expect(await f.active()).toEqual([first.favourite])
  if (!armed) f.db.$client.exec('DROP TRIGGER fail')
  armed = false
  expect((await f.promote(y.id,first.favourite.id)).changed).toBe(true)
})

test('AC10 header and request hygiene, required, invalid and extra fields', async () => {
  const f = await setup()
  const target = path((await f.rated()).id)
  for (const [body,field,code] of [[{},'expectedFavouriteId','required'],[{ personId: f.id },'personId','unknown_field'],
    ...[1,'','bad'].map(expectedFavouriteId => [{ expectedFavouriteId },'expectedFavouriteId','invalid_type'] as const)] as const)
    await failure(await f.send(target,body,'PUT'),422,'validation_failed',{ issues: [{ field,code }] })
  for (const h of ['', 'bad']) await failure(await f.request('/api/'+target,f.cookie,{},
    h ? { 'X-Crema-Person': h } : {},'PUT'),400,'person_required')
  for (const [type,data,status] of [['text/plain',{},415],['application/json','x'.repeat(17000),413],
    ['application/json',null,400]] as const)
    expect((await f.request('/api/'+target,f.cookie,data,{ 'Content-Type': type },'PUT')).status).toBe(status)
  expect(f.favs()).toEqual([])
})

test.each(['switch','delete','expire'])('AC11 AC11a %s between authentication and lock', async action => {
  const hooks: { run?: () => void } = {}
  const f = await setup({ beforeWrite: () => hooks.run?.() })
  const b = await f.profile('B')
  const s = await f.rated()
  hooks.run = () => {
    const db = open(f.db.$client.name,false)
    try {
      if (action === 'switch') db.prepare('UPDATE sessions SET active_person_id=?, selection_revision=selection_revision+1 WHERE active_person_id=?').run(b.id,f.id)
      else db.exec(action === 'delete' ? 'DELETE FROM sessions' : "UPDATE sessions SET expires_at='2000-01-01'")
    } finally { db.close() }
  }
  if (action === 'switch') await failure(await f.put(s.id),409,'person_mismatch',{ activePersonId: b.id })
  else await failure(await f.put(s.id),401,'unauthenticated')
  expect(f.favs()).toEqual([])
})

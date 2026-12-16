import { expect,test } from 'vitest'
import { open } from '../../src/persistence/open'
import { failure } from '../fixtures/api'
import { answers, fixture,key } from './fixture'

test('AC22 personal shot reads, updates, prefill and targets stay isolated',async () => {
  const f = await fixture()
  const b = await f.profile('B')
  const shot = await f.log()
  const first = await f.rate(shot.id)
  const before = f.rows()
  const path = 'shots/'+shot.id
  await failure(await b.send(path),404,'not_found')
  await failure(await b.send(path+'/rating',answers,'PUT'),404,'not_found')
  expect(f.rows()).toEqual(before)
  const query = '?bagId='+shot.bagId
  expect(await b.ok('next-shot'+query)).toMatchObject({ source: 'empty',recipe: { grinderId: shot.grinderId } })
  expect((await b.ok('open-bags'))[0].lastShot).toBeNull()
  await b.ok('me',{ targetRatio: 3 },'PATCH')
  f.advance()
  const second = await b.ok('shots',f.body)
  const other = await b.ok('shots/'+second.id+'/rating',answers,'PUT')
  expect(other.suggestion.reasonKey).toBe('ratio_off')
  expect(first.suggestion.reasonKey).toBe('sour_fast')
  const { coffeeFavourite, ...row } = first
  expect(coffeeFavourite).toBeNull()
  expect(await f.list()).toEqual([row])
  expect((await f.next()).fromShot.id).toBe(shot.id)
  await f.rate(shot.id,{ expectedOpId: first.rating.opId,taste: 1 })
  const { coffeeFavourite: current, ...otherRow } = other
  expect(current).toBeNull()
  expect(await b.ok('shots'+query)).toEqual([otherRow])
})

test('AC2 AC22.6 write rechecks profile under lock after another connection switches',async () => {
  let hook: (() => void) | undefined
  const f = await fixture({ beforeWrite: () => hook?.() })
  const b = await f.profile('B')
  const shot = await f.log()
  const before = f.rows()
  for (const [path,body,method] of [['shots',f.body,'POST'],['shots/'+shot.id+'/rating',answers,'PUT']] as const) {
    await failure(await f.request('/api/'+path,f.cookie,body,{ 'Idempotency-Key': key() },method),
      400,'person_required')
    hook = () => {
      const db = open(f.db.$client.name,false)
      try { db.prepare('UPDATE sessions SET active_person_id=?, selection_revision=selection_revision+1 WHERE active_person_id=?')
        .run(b.id,f.id) } finally { db.close() }
    }
    await failure(await f.send(path,body,method),409,'person_mismatch',{ activePersonId: b.id })
    f.db.$client.prepare('UPDATE sessions SET active_person_id=?').run(f.id)
    expect(f.rows()).toEqual(before)
  }
})

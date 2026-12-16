import { expect, test } from 'vitest'
import { suggestNext } from '@crema/domain'
import { createdAt, id } from '../fixtures/entities'
import { failure } from '../fixtures/api'
import { answers, fixture, key } from './fixture'

test('AC9 AC10 AC11 every decision through PUT including clamped limits and replacement',async () => {
  const f = await fixture()
  await f.edit(f.g,{ finerIs: 'lower' })
  for (const [reasonKey,taste,strength,overall,timeS,yieldG,variable,from,to] of [
    ['sour_fast',-1,0,3,20,36,'grind',12,11],['bitter_slow',1,0,3,31,36,'grind',12,13],
    ['ratio_off',-1,0,3,20,50,'yield',50,36],['sour',-1,0,3,27,36,'yield',36,38],
    ['bitter',1,0,3,27,36,'yield',36,34],['weak',0,-1,3,27,36,'yield',36,34],
    ['strong',0,1,3,27,36,'yield',36,38],['balanced',0,0,3,27,36,null,null,null],
    ['dialled_in',0,0,4,27,36,null,null,null],['limits_reached',1,0,2,27,5,null,null,null],
  ] as const) {
    if (yieldG === 5) await f.ok('me',{ targetRatio: 1 },'PATCH')
    const shot = await f.log({ timeS,yieldG,doseG: yieldG === 5 ? 5 : 18 })
    const opId = key()
    const at = f.advance()
    const detail = await f.rate(shot.id,{ taste,strength,overall },opId)
    expect(detail.rating).toEqual({ taste,strength,overall,opId,createdAt: at })
    const kind = variable ? 'adjust' : 'keep'
    expect(detail.suggestion).toEqual({ kind,reasonKey,variable,from,to,createdAt: at })
    expect(f.rows().suggestions.at(-1)).toMatchObject({ shotId: shot.id,...detail.suggestion })
    expect(suggestNext({ shot, rating: detail.rating, grinder: detail.grinder,bag: detail.bag,
      coffee: detail.bag.coffee,targets: await f.ok('me') })).toEqual(variable
      ? { kind,reasonKey,variable,from,to } : { kind,reasonKey })
    const now = f.advance()
    const updated = await f.rate(shot.id,{ taste: 0,overall: 5,expectedOpId: opId })
    expect(updated.suggestion).toMatchObject({ createdAt: now,variable: null,from: null,to: null })
    expect(updated.rating.createdAt).toBe(now)
    for (const rows of [f.rows().ratings,f.rows().suggestions]) expect(rows.filter(r => r.shotId === shot.id)).toHaveLength(1)
  }
})

for (const first of [true,false]) for (const fault of ['hook','trigger']) {
  test('AC12 rollback '+fault+(first ? ' first rating' : ' re-rating'),async () => {
    let fail = false
    let seen
    const f = await fixture({ afterRatingWrite(db,shotId) {
      if (fail) {
        seen = db.$client.prepare('SELECT op_id FROM ratings WHERE shot_id=?').pluck().get(shotId)
        throw Error('injected')
      }
    } })
    const shot = await f.log()
    const path = 'shots/'+shot.id
    const expectedOpId = first ? null : (await f.rate(shot.id)).rating.opId
    const before = f.rows()
    const detail = await f.ok(path)
    const op = key()
    const put = () => f.send(path+'/rating',{ ...answers,taste: 1,expectedOpId },'PUT',op)
    f.advance()
    fail = fault === 'hook'
    const actions = ['INSERT','UPDATE']
    if (!fail) for (const action of actions) f.db.$client.exec(`CREATE TEMP TRIGGER fail_${action}
      BEFORE ${action} ON suggestions BEGIN SELECT RAISE(ABORT,'injected'); END`)
    await failure(await put(),500,'internal')
    if (fail) expect(seen).toBe(op)
    else for (const action of actions) f.db.$client.exec('DROP TRIGGER fail_'+action)
    expect(f.rows()).toEqual(before)
    expect(await f.ok(path)).toEqual(detail)
    fail = false
    expect((await put()).status).toBe(200)
    expect(f.rows().ratings[0]?.opId).toBe(op)
  })
}

test('AC12a keyed retries, intervening saves, unchanged answers, lost request and lost response',async () => {
  let fail = false
  const f = await fixture({ afterRatingWrite() { if (fail) throw Error('injected') } })
  const { id } = await f.log()
  const k1 = key(), k2 = key(), k3 = key()
  const put = (op: string,expectedOpId: string | null) =>
    f.send('shots/'+id+'/rating',{ ...answers,expectedOpId },'PUT',op)
  const first = await f.rate(id,{},k1)
  const before = f.rows()
  f.advance()
  expect(await f.rate(id,{},k1)).toEqual(first)
  await f.archive(f.g)
  expect((await f.rate(id,{},k1)).suggestion).toEqual(first.suggestion)
  expect(f.rows()).toEqual(before)
  fail = true
  await failure(await put(k2,k1),500,'internal')
  fail = false
  expect((await put(k2,k1)).status).toBe(200)
  const now = f.advance()
  const updated = await f.rate(id,{ expectedOpId: k2 },k3)
  expect(updated.rating).toMatchObject({ opId: k3,createdAt: now })
  expect(updated.suggestion.reasonKey).toBe('grinder_archived')
  const after = f.rows()
  f.advance()
  expect(await f.rate(id,{ expectedOpId: k2 },k3)).toEqual(updated)
  for (const r of [await put(key(),k2),await put(k2,k1)]) {
    expect(r.status).toBe(409)
    expect(await r.json()).toEqual({ error: { code: 'rating_changed',messageKey: 'rate.changedMeanwhile',details: {} } })
  }
  for (const k of ['', 'x'.repeat(7),'x'.repeat(65)]) await failure(await put(k,k3),400,'idempotency_key_required')
  expect(f.rows()).toEqual(after)
})

test('AC12a.5 AC13 competing first ratings, updates, identical key and incomplete history',async () => {
  const f = await fixture()
  const shot = await f.log()
  const path = 'shots/'+shot.id
  let expectedOpId: string | null = null
  for (const same of [false,false,true]) {
    const a = key(), b = same ? a : key()
    const put = (op: string,taste: number) => f.send(path+'/rating',{ ...answers,taste,expectedOpId },'PUT',op)
    const replies = await Promise.all([put(a,-1),put(b,same ? -1 : 1)])
    expect(replies.map(r => r.status).sort()).toEqual([200,same ? 200 : 409])
    const winner = await replies.find(r => r.ok)!.json()
    if (same) expect(await replies[1]!.json()).toEqual(winner)
    expect(await f.ok(path)).toEqual(winner)
    const rating = f.rows().ratings[0]!
    expect(rating.taste).toBe(rating.opId === a ? -1 : 1)
    expect(rating.opId).toBe(winner.rating.opId)
    expect(winner.suggestion).toMatchObject(suggestNext({ shot,rating,targets: await f.ok('me'),
      grinder: winner.grinder,bag: winner.bag,coffee: winner.bag.coffee })!)
    expectedOpId = rating.opId
  }
  f.db.$client.exec('DELETE FROM ratings')
  await failure(await f.send(path),500,'internal')
  f.db.$client.exec('DELETE FROM suggestions')
  await f.rate(shot.id)
  f.db.$client.exec('DELETE FROM suggestions')
  await failure(await f.send(path),500,'internal')
})

test('AC14 malformed ratings and unknown shots fail without a write',async () => {
  const f = await fixture()
  const shot = await f.log()
  expect(shot.createdAt).toBe(createdAt)
  for (const changes of [{ taste: 3 },{ strength: -2 },{ overall: 0 },{ overall: 4.5 },{ taste: undefined },
    { foo: true },{ taste: '-1' },{ expectedOpId: undefined },{ expectedOpId: 'no' }]) {
    const r = await f.send('shots/'+shot.id+'/rating',{ ...answers,...changes },'PUT')
    expect(r.status).toBe(422)
    expect(await r.json()).toMatchObject({ error: { code: 'validation_failed',details: {
      issues: [{ field: Object.keys(changes)[0] }] } } })
  }
  for (const bad of [id(),'bad']) await failure(await f.send('shots/'+bad+'/rating',answers,'PUT'),404,'not_found')
  expect(f.rows()).toMatchObject({ ratings: [],suggestions: [] })
})

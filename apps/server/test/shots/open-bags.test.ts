import { expect,test } from 'vitest'
import { fixture } from './fixture'

test('AC23 available bags sorted by personal last shot then opened date and creation',async () => {
  const f = await fixture()
  const bags = [f.body.bagId]
  for (const openedDate of ['2026-01-03','2026-01-01','2026-01-03',null,null]) {
    f.advance()
    bags.push((await f.ok('bags',{ newCoffee: { name: String(bags.length),roaster: 'R' },openedDate })).id)
  }
  await f.log({ bagId: bags[2] })
  const createdAt = f.advance()
  const { id } = await f.log()
  await f.rate(id)
  const cards = await f.ok('open-bags')
  expect(cards.map((r: {bag:{id:string}}) => r.bag.id)).toEqual([0,2,3,1,5,4].map(i => bags[i]))
  expect(cards[0].lastShot).toEqual({ id,createdAt,doseG: 18,yieldG: 36,timeS: 20,rated: true })
  expect(cards[1].lastShot.rated).toBe(false)
  expect(cards[2].lastShot).toBeNull()
  await f.archive(f.b)
  await f.archive('coffees/'+cards[1].bag.coffee.id)
  expect(await f.ok('open-bags')).toEqual(cards.slice(2))
})

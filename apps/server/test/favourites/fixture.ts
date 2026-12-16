import { fixture } from '../shots/fixture'
import { selection } from '../equipment/fixture'
import { favourites } from '../../src/persistence/schema'

export const path = (id: string) => 'shots/'+id+'/favourite'
export async function setup(options: Parameters<typeof fixture>[0] = {}) {
  const f = await fixture(options)
  const coffee = f.c.split('/')[1]!
  const fresh = () => f.ok('bags',selection(coffee))
  const rated = async (values = {}, answers = {}) => f.rate((await f.log(values)).id, answers)
  const put = (id: string, expectedFavouriteId: string | null = null) =>
    f.send(path(id),{ expectedFavouriteId },'PUT','')
  const promote = (id: string, expectedFavouriteId: string | null = null) =>
    f.ok(path(id),{ expectedFavouriteId },'PUT','')
  const rows = () => f.db.select().from(favourites).orderBy(favourites.id).all()
  const snapshot = () => ({ ...f.rows(), favourites: rows() })
  const nextBag = async () => {
    const bag = await fresh()
    return f.ok('next-shot?bagId='+bag.id)
  }
  return { ...f, coffee, fresh, rated, put, promote, favs: rows, snapshot, nextBag,
    active: () => f.ok('favourites'), history: () => f.ok('favourites/history?coffeeId='+coffee) }
}

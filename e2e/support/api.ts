import { randomBytes } from 'node:crypto'
import { expect, type Page } from '@playwright/test'
import { copy,input,seed,select,session,submit,test as base } from '../fixtures'
import { api,names } from './seed'

export const link = (page: Page,name: string) => page.getByRole('link',{ name,exact: true }).click()
export const rating = { taste: -1,strength: 0,overall: 3,expectedOpId: null }
export const recipe = { grind: 12,doseG: 18,yieldG: 36,timeS: 20,note: null }
export const localized = (n: string) => test.info().project.name === 'fr' ? n.replace('.',',') : n

export async function personal(page: Page,path: string,data?: object,method = data ? 'POST' : 'GET') {
  const headers = { 'X-Crema-Person': (await session(page)).activePersonId,
    'Idempotency-Key': randomBytes(16).toString('hex') }
  const r = await page.request.fetch('/api/'+path,{ headers,method,data })
  expect(r.status(),path).toBe(method === 'POST' ? 201 : 200)
  return r.json()
}

export async function saveShot(page: Page) {
  await submit(page)
  await expect(page.locator('h1')).toHaveText(copy().rate.title)
  return page.url().split('/').at(-2)!
}
export async function fill(page: Page,grind = '12') {
  for (const [name,value] of Object.entries({ grind,doseG: '18',yieldG: '36',timeS: '20',note: 'Typed' }))
    await input(page,name).fill(value)
}

export async function score(page: Page,taste = -1) {
  for (const [field,n] of Object.entries({ taste,strength: 0,overall: 3 }))
    await page.locator('label:has(input[name='+field+'][value="'+n+'"])').click()
}

async function prepare(page: Page,other: Page) {
  const grinder = await api(page,'grinders',{ name: 'Mill',finerIs: 'higher' })
  const bag = await api(page,'bags',{ newCoffee: { ...names,origin: 'Nyeri' },openedDate: '2026-01-01',roastDate: '2025-12-30' })
  const g = 'grinders/'+grinder.id,b = 'bags/'+bag.id,c = 'coffees/'+bag.coffee.id
  const log = (values = {}) => personal(page,'shots',{ ...recipe,bagId: bag.id,bagVersion: 1,grinderId: grinder.id,...values })
  const rate = (id: string,changes = {}) => personal(page,'shots/'+id+'/rating',{ ...rating,...changes },'PUT')
  const rated = async () => rate((await log()).id)
  const edit = async (path: string,values: object) =>
    api(other,path,{ ...values,expectedVersion: (await api(other,path)).version },'PATCH')
  const archive = async (path: string,undo = false) =>
    api(other,path+(undo ? '/unarchive' : '/archive'),{ expectedVersion: (await api(other,path)).version })
  const next = async () => {
    await page.goto('/'+b+'/shots/new')
    await expect(input(page,'timeS')).toBeVisible()
  }
  return { other,g,b,c,grinder,bag,log,rate,rated,edit,archive,next,
    list: () => personal(page,'shots?bagId='+bag.id) }
}
export const test = base.extend<{ shared: Awaited<ReturnType<typeof prepare>> }>({
  shared: async ({ page,browser,instance },use) => {
    const people = await seed(page,instance)
    const other = await browser.newPage({ baseURL: instance.baseURL,viewport: { width: 360,height: 800 } })
    try {
      await seed(other,instance,[],false)
      await select(other,people[1]!.id)
      await use(await prepare(page,other))
    } finally { await other.close() }
  },
})

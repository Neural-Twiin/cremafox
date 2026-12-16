import { expect,type Page } from '@playwright/test'
import { click,copy,input,signIn,submit } from './fixtures'
import { fill,link,personal,rating,score,test } from './support/api'
import { checkScreen } from './support/checks'

test('AC40 AC41 lost create response, explicit retry after sign-in and one stored shot',async ({ page,shared: f,instance }) => {
  await f.next()
  await fill(page)
  let id = ''
  const attempts: { key: string, body: string }[] = []
  page.on('request',r => {
    if (r.method() === 'POST' && r.url().endsWith('/api/shots')) {
      attempts.push({ key: r.headers()['idempotency-key']!,body: r.postData()! })
    }
  })
  await page.route('**/api/shots',async route => {
    const r = await route.fetch()
    expect(r.status()).toBe(201)
    id = (await r.json()).id
    await route.abort()
  },{ times: 1 })
  await submit(page)
  await expect(page.getByText(copy().create.unconfirmed)).toBeVisible()
  await expect(input(page,'grind')).not.toBeEditable()
  await checkScreen(page,'S10-unconfirmed')
  await click(page,copy().common.tryAgain)
  await expect(page).toHaveURL('/shots/'+id+'/rate')
  expect(attempts).toHaveLength(2)
  expect(attempts[0]!.key).toMatch(/^[0-9a-f]{32}$/)
  expect(attempts[1]).toEqual(attempts[0])
  await score(page)
  let sends = 0
  page.on('request',r => { if (r.method() === 'PUT') sends++ })
  await page.context().clearCookies()
  await submit(page)
  await expect(page.getByRole('dialog')).toBeVisible()
  await expect(page.locator('input:checked')).toHaveCount(3)
  await signIn(page,instance)
  await expect(page.getByRole('dialog')).toHaveCount(0)
  expect(sends).toBe(1)
  await submit(page)
  await expect(page.locator('.suggestion')).toBeVisible()
  expect(sends).toBe(2)
  await page.goto('/'+f.b)
  await expect(page.locator('li')).toHaveCount(1)
})

async function loseRating(page: Page) {
  let saved: { rating: { opId: string,createdAt: string } } | undefined
  const keys: string[] = []
  page.on('request',r => { if (r.method() === 'PUT') keys.push(r.headers()['idempotency-key']!) })
  await page.route('**/rating',async route => {
    const result = await route.fetch()
    expect(result.status()).toBe(200)
    saved = await result.json()
    await route.abort()
  },{ times: 1 })
  await submit(page)
  await expect(page.getByText(copy().rate.unconfirmed)).toBeVisible()
  await expect(page.getByRole('radio').first()).toBeDisabled()
  await checkScreen(page,'S11-unconfirmed')
  return { keys,saved: saved! }
}

test('AC40 lost rating reply then grinder archived replays original adjustment',async ({ page,shared: f }) => {
  const { id } = await f.log()
  await page.goto('/shots/'+id+'/rate')
  await score(page)
  const { keys } = await loseRating(page)
  await f.archive(f.g)
  await click(page,copy().common.tryAgain)
  await expect(page.locator('h2')).toHaveText(copy().sugg.adjust.grindFiner)
  expect(keys).toEqual([keys[0],keys[0]])
})

for (const race of [false,true]) test('AC40 unchanged rerating lost reply, intervening rating '+race,async ({ page,shared: f }) => {
  const { id } = await f.rated()
  await page.goto('/'+f.b)
  await link(page,copy().sugg.editRating)
  const { saved,keys } = await loseRating(page)
  if (race) {
    const tab = await page.context().newPage()
    await personal(tab,'shots/'+id+'/rating',{ ...rating,taste: 1,expectedOpId: saved.rating.opId },'PUT')
    await tab.close()
  }
  await click(page,copy().common.tryAgain)
  if (race) {
    await expect(page.getByText(copy().rate.changedMeanwhile)).toBeVisible()
    await expect(page.locator('input[name=taste]:checked')).toHaveValue('1')
    expect((await f.list())[0].rating.taste).toBe(1)
  } else {
    await expect(page.locator('.suggestion')).toBeVisible()
    expect((await f.list())[0].rating.createdAt).toBe(saved.rating.createdAt)
  }
  expect(keys).toEqual([keys[0],keys[0]])
})

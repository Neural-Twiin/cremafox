import { expect } from '@playwright/test'
import { click,copy,people,pick,select,signIn } from './fixtures'
import { personal,test } from './support/api'
import { card,compare,make,promote,replace,suggest } from './support/favourites'

test('AC34 lost committed reply retries without another replacement',async ({ page,shared:f }) => {
  const x = await f.rated()
  await promote(page,x.id)
  await suggest(page,(await f.rated()).id)
  await page.route('**/favourite',async route => {
    const result = await route.fetch()
    expect((await result.json()).changed).toBe(true)
    await route.abort()
  },{ times:1 })
  await make(page).click()
  await click(page,copy().fav.replace)
  await expect(page.getByText(copy().fav.unconfirmed)).toBeVisible()
  const retry = page.waitForResponse('**/favourite')
  await click(page,copy().common.tryAgain)
  expect((await (await retry).json()).changed).toBe(false)
  await expect(page.locator('.suggestion .badge')).toHaveText(copy().sugg.isFavourite)
  await page.goto('/'+f.c)
  await expect(page.locator('ol li')).toHaveCount(1)
})

for (const scenario of ['replace','first','new current','other bag','other suggestion'])
  test('AC34 interrupted '+scenario,async ({ page,shared:f,instance }) => {
    const other = scenario.startsWith('other')
    const bag = scenario === 'replace' || scenario === 'other bag'
    const x = await f.rated(), y = await f.rate((await f.log({ grind:14 })).id)
    const alex = (await people(page))[0]!.id
    const current = bag ? await promote(page,x.id) : null
    if (bag) {
      await page.goto('/'+f.b)
      await make(page).click()
      await expect(compare(page)).toContainText('12')
    } else {
      await suggest(page,y.id)
      await expect(make(page)).toBeVisible()
    }
    const requests: string[] = []
    page.on('request',r => { if (r.url().endsWith('/favourite')) requests.push(r.postData()!) })
    await page.context().clearCookies()
    const response = page.waitForResponse('**/favourite')
    if (bag) await click(page,copy().fav.replace)
    else await make(page).click()
    expect((await response).status()).toBe(401)
    await expect(compare(page)).toContainText(copy().error.session_expired)
    if (scenario === 'new current') {
      await select(f.other,alex)
      await promote(f.other,x.id)
    }
    await signIn(page,instance)
    await expect(page.locator('h1')).toHaveText(copy().picker.title)
    const reads: string[] = []
    page.on('request',r => { if (r.method() === 'GET') reads.push(r.url()) })
    await pick(page,other ? 'Bea' : 'Alex')
    if (other) {
      await expect(page).toHaveURL('/'+f.b)
      await expect(page.getByText(copy().bagDetail.noShots)).toBeVisible()
      await expect(card(page)).toHaveCount(0)
      await expect(compare(page)).toHaveCount(0)
      expect(reads.some(url => url.endsWith('/api/shots/'+y.id))).toBe(false)
      expect(requests).toHaveLength(1)
      return
    }
    if (bag) {
      await expect(compare(page)).toContainText('12')
      await expect(compare(page)).toContainText('14')
      expect(requests).toHaveLength(1)
      expect((await replace(page)).request().postDataJSON()).toEqual({ expectedFavouriteId: current.id })
    } else {
      await expect(make(page)).toBeVisible()
      await expect(compare(page)).toHaveCount(0)
      expect(requests).toHaveLength(1)
      if (scenario === 'new current') {
        await make(page).click()
        await expect(compare(page)).toContainText('12')
        expect(requests).toHaveLength(1)
        return
      }
      const result = page.waitForResponse('**/favourite')
      await make(page).click()
      expect((await result).status()).toBe(200)
      expect((await result).request().postDataJSON()).toEqual({ expectedFavouriteId:null })
    }
    expect((await personal(page,'favourites'))[0].shotId).toBe(y.id)
    expect(requests).toHaveLength(2)
  })

test('AC27 profile mismatch discards the comparison and loads the new person’s bag',async ({ page,shared:f }) => {
  await promote(page,(await f.rated()).id)
  const y = await f.rated()
  await suggest(page,y.id)
  await make(page).click()
  await select(page,(await people(page))[1]!.id)
  await replace(page,409)
  await expect(compare(page)).toContainText(copy().error.person_mismatch)
  await click(page,copy().common.reload)
  await expect(page).toHaveURL('/'+f.b)
  await expect(page.getByText(copy().bagDetail.noShots)).toBeVisible()
  await expect(card(page)).toHaveCount(0)
})

import { expect } from '@playwright/test'
import { click,copy,input } from './fixtures'
import { test } from './support/api'
import { checkScreen } from './support/checks'
import { api } from './support/seed'
import { banner,card,compare,fresh,make,notice,promote,replace,suggest } from './support/favourites'

test('AC35 X9 S12, S14, changed comparison, uncertain save and badge',async ({ page,shared:f }) => {
  const x = await f.rated()
  const z = await f.rate((await f.log({ grind:14 })).id)
  const y = await f.rate((await f.log({ grind:16 })).id,{ taste:0,overall:4 })
  const first = await promote(page,x.id)
  await suggest(page,z.id)
  await expect(make(page)).toBeVisible()
  await checkScreen(page,'S12-favourite-secondary')
  await suggest(page,y.id)
  await expect(make(page)).toHaveClass('primary')
  await checkScreen(page,'S12-favourite-primary')
  await make(page).click()
  await expect(compare(page)).toBeVisible()
  await checkScreen(page,'S14-compare')
  await promote(page,z.id,first.id)
  await replace(page,409)
  await expect(compare(page)).toContainText(notice())
  await checkScreen(page,'S14-changed')
  await page.route('**/favourite',route => route.fulfill({ status:500 }),{ times:1 })
  await replace(page,500)
  await expect(page.getByText(copy().fav.unconfirmed)).toBeVisible()
  await checkScreen(page,'S14-unconfirmed')
  await click(page,copy().common.tryAgain)
  await expect(page.locator('.suggestion .badge')).toHaveText(copy().sugg.isFavourite)
  await checkScreen(page,'S12-favourite-badge')
})

test('AC35 X9 S4 S5 S7 stars, S13 states, S8 history and archive',async ({ page,shared:f }) => {
  const x = await f.rated()
  const first = await promote(page,x.id)
  await promote(page,(await f.rate((await f.log({ grind:14 })).id)).id,first.id)
  await f.log()
  for (const [path,state] of [['/','S4'],['/bags/new','S5'],['/coffees','S7']] as const) {
    await page.goto(path)
    await expect(page.getByText(copy().bag.yourFavourite)).toBeAttached()
    await checkScreen(page,state+'-star')
  }
  await page.goto('/'+f.b)
  await expect(make(page)).toHaveCount(1)
  await expect(page.getByText(copy().shotRow.rateToFavourite)).toBeVisible()
  await checkScreen(page,'S13-favourite')
  await page.goto('/'+f.c)
  await expect(page.getByText(copy().coffee.favouriteHistory)).toBeVisible()
  await checkScreen(page,'S8-history')
  await f.archive(f.g)
  await page.reload()
  await expect(card(page)).toContainText(copy().common.archivedBadge)
  await checkScreen(page,'S8-archived')
})

test('AC35 X9 S10 favourite F C R N',async ({ page,shared:f }) => {
  await promote(page,(await f.rated()).id)
  const path = '/bags/'+await fresh(page,f.bag.coffeeId)+'/shots/new'
  for (const mode of ['F','C','R','N']) {
    if (mode === 'C') await f.edit(f.g,{ maxSetting:10 })
    if (mode === 'R') {
      await f.archive(f.g)
      await api(page,'grinders',{ name:'Other',finerIs:'lower' })
    }
    if (mode === 'N') await f.archive('grinders/'+(await api(page,'grinders?active=1'))[0].id)
    await page.goto(path)
    await expect(page.getByText(banner())).toBeVisible()
    await expect(input(page,'grind')).toHaveValue(mode === 'F' || mode === 'C' ? '12' : '')
    if (mode === 'N') await expect(page.getByText(copy().shot.noGrinderTitle)).toBeVisible()
    await checkScreen(page,'S10-favourite-'+mode)
  }
})

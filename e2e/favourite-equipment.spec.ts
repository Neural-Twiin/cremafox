import { expect } from '@playwright/test'
import { click,copy,input,submit } from './fixtures'
import { link,localized,personal,saveShot,test } from './support/api'
import { api } from './support/seed'
import { banner,fresh,openBag,promote } from './support/favourites'

test('AC32a lower max through grinder editor and correct the flagged favourite',async ({ page,shared:f }) => {
  await promote(page,(await f.rated()).id)
  await f.other.goto('/'+f.g+'/edit')
  await input(f.other,'maxSetting').fill('10')
  const saved = f.other.waitForResponse(r => r.request().method() === 'PATCH')
  await submit(f.other)
  expect((await saved).status()).toBe(200)
  await openBag(page)
  await expect(input(page,'grind')).toHaveValue('12')
  await expect(page.locator('.error')).toContainText('10')
  await input(page,'timeS').fill('27')
  await submit(page)
  await expect(page.getByRole('alert')).toContainText('12')
  await expect(input(page,'grind')).toBeFocused()
  await input(page,'grind').fill('10')
  await saveShot(page)
})

for (const action of ['choose','add','restore']) test('AC32b archived grinder '+action,async ({ page,shared:f }) => {
  const { shot,common } = copy()
  await promote(page,(await f.rated()).id)
  await f.archive(f.g)
  const spare = action === 'choose' ? await api(page,'grinders',{ name:'H',finerIs:'higher' }) : null
  await page.goto('/bags/'+await fresh(page,f.bag.coffeeId)+'/shots/new')
  await expect(page.getByText(banner())).toBeVisible()
  await expect(input(page,'grind')).toHaveValue('')
  await expect(page.getByText(shot.grinderArchivedHint.replace('{value}','12').replace('{grinder}','Mill'))).toBeVisible()
  await expect(input(page,'doseG')).toHaveValue('18')
  await expect(input(page,'yieldG')).toHaveValue('36')
  await input(page,'timeS').fill('27')
  await input(page,'note').fill('Keep')
  if (spare) {
    await expect(page.locator('select')).toHaveValue('')
    await submit(page)
    await expect(page.getByRole('alert')).toContainText(shot.chooseGrinder)
    await page.locator('select').selectOption(spare.id)
  } else {
    const save = page.locator('button[type=submit]')
    await expect(save).toBeDisabled()
    await expect(save).toHaveAccessibleDescription(shot.saveBlockedNoGrinder)
    if (action === 'restore') {
      await link(page,shot.showArchivedGrinders)
      await click(page,common.unarchive)
    } else {
      await link(page,copy().grinder.add)
      await input(page,'name').fill('New')
      await page.locator('[value=lower]').check()
      await submit(page)
    }
    await expect(page.locator('select:visible option:checked')).toHaveText(action === 'add' ? 'New' : 'Mill')
  }
  await input(page,'grind').fill('7')
  const id = await saveShot(page)
  expect(await personal(page,'shots/'+id)).toMatchObject({ grind:7,doseG:18,yieldG:36,timeS:27,note:'Keep' })
})

test('AC32c untouched favourite retains precision after step change',async ({ page,shared:f }) => {
  await f.edit(f.g,{ stepSize:0.25 })
  await promote(page,(await f.rate((await f.log({ grind:12.25 })).id)).id)
  await f.edit(f.g,{ stepSize:1 })
  await openBag(page)
  await expect(input(page,'grind')).toHaveValue(localized('12.25'))
  await input(page,'timeS').fill('27')
  const id = await saveShot(page)
  expect((await personal(page,'shots/'+id)).grind).toBe(12.25)
})

import { expect,type Page } from '@playwright/test'
import { click,copy,input,submit } from './fixtures'
import { fill,link,localized,personal,saveShot,test } from './support/api'
import { checkScreen } from './support/checks'
import { api,mill,names } from './support/seed'

async function change(page: Page,path: string,field: 'finerIs' | 'maxSetting') {
  await page.goto('/'+path+'/edit')
  if (field === 'finerIs') await page.locator('[value=lower]').check()
  else await input(page,field).fill('10')
  const saved = page.waitForResponse(r => r.request().method() === 'PATCH')
  await submit(page)
  expect((await saved).status()).toBe(200)
}

test('AC35 S9 lowers max, S10 flags and clamps',async ({ page,shared: f }) => {
  await f.rated()
  await change(f.other,f.g,'maxSetting')
  await f.next()
  await expect(input(page,'grind')).toHaveValue('13')
  await expect(page.locator('.error')).toContainText('10')
  await checkScreen(page,'S10-C')
  await input(page,'timeS').fill('27')
  await submit(page)
  await expect(input(page,'grind')).toBeFocused()
  await click(page,copy().shot.coarser)
  await expect(input(page,'grind')).toHaveValue('10')
  await saveShot(page)
})

test('AC35a preserve precision after step edit and disable at fractional bound',async ({ page,shared: f }) => {
  await f.edit(f.g,{ stepSize: 0.25 })
  await f.log({ grind: 12.25 })
  await f.edit(f.g,{ stepSize: 1 })
  await f.next()
  await expect(input(page,'grind')).toHaveValue(localized('12.25'))
  await checkScreen(page,'S10-U')
  await input(page,'timeS').fill('27')
  const id = await saveShot(page)
  expect((await personal(page,'shots/'+id)).grind).toBe(12.25)
  await f.edit(f.g,{ maxSetting: 12.25 })
  await f.next()
  await input(page,'grind').fill('11.25')
  await click(page,copy().shot.finer)
  await expect(input(page,'grind')).toHaveValue(localized('12.25'))
  await expect(page.getByText(copy().shot.finer,{ exact: true })).toHaveAttribute('aria-disabled','true')
})

test('AC35b lowered, disjoint and widened bounds keep all values',async ({ page,shared: f }) => {
  for (const [minSetting,maxSetting,grind] of [[null,20,'13'],[11,20,'12'],[null,10,'15']] as const) {
    await f.edit(f.g,{ minSetting,maxSetting })
    await f.next()
    await fill(page,grind)
    await f.edit(f.g,{ minSetting: 0,maxSetting: maxSetting === 10 ? 20 : 10 })
    if (maxSetting === 20) {
      await submit(page)
      await expect(page.locator('.error')).toContainText('10')
      if (minSetting) await input(page,'grind').fill('10')
      else await click(page,copy().shot.finer)
      await expect(input(page,'grind')).toHaveValue('10')
    }
    const id = await saveShot(page)
    expect(await personal(page,'shots/'+id)).toMatchObject({ grind: maxSetting === 10 ? 15 : 10,
      note: 'Typed',timeS: 20,doseG: 18,yieldG: 36 })
  }
})

for (const scenario of ['before','applied','step','typed','update'])
  test('AC35c direction correction '+scenario,async ({ page,shared: f }) => {
    const { shot,sugg } = copy()
    const original = await f.rated()
    if (scenario === 'step') await f.log()
    if (scenario !== 'before' && scenario !== 'update') await f.next()
    await change(f.other,f.g,'finerIs')
    if (scenario === 'update') {
      await page.goto('/shots/'+original.id+'/suggestion')
      await expect(page.getByText(sugg.directionChanged)).toBeVisible()
      await link(page,sugg.editRating)
      await click(page,copy().rate.update)
      await expect(page.locator('.suggestion strong')).toContainText('12 → 11')
      return
    }
    if (scenario === 'before') {
      await f.next()
      await expect(page.getByText(shot.prefill.notApplied)).toBeVisible()
      await expect(page.getByText(shot.directionChangedHint.replace('{to}','13'))).toBeVisible()
      await expect(page.locator('.shot-form .badge')).not.toContainText(shot.changedBadge.split('{')[0]!)
      await expect(input(page,'grind')).toHaveValue('12')
      await click(page,shot.finer)
      await expect(input(page,'grind')).toHaveValue('11')
      return
    }
    await input(page,'timeS').fill('27')
    await input(page,'note').fill('Keep')
    if (scenario === 'typed') {
      await input(page,'grind').fill('1')
      await input(page,'grind').fill('13')
      const posted = page.waitForRequest(r => r.url().endsWith('/api/shots'))
      await saveShot(page)
      expect((await posted).postDataJSON()).not.toHaveProperty('appliedFinerIs')
      return
    }
    if (scenario === 'step') await click(page,shot.finer)
    await expect(input(page,'grind')).toHaveValue('13')
    const before = await f.list()
    const post = page.waitForResponse(r => r.url().endsWith('/api/shots'))
    await submit(page)
    expect((await post).status()).toBe(409)
    await expect(page.getByText(shot.directionChangedOnForm.replace('{value}','13'))).toBeVisible()
    await expect(input(page,'grind')).toBeFocused()
    expect(await f.list()).toEqual(before)
    if (scenario === 'step') {
      await click(page,shot.finer)
      await expect(input(page,'grind')).toHaveValue('11')
    } else {
      const id = await saveShot(page)
      expect(await personal(page,'shots/'+id)).toMatchObject({ grind: 13,note: 'Keep',doseG: 18,yieldG: 36,timeS: 27 })
    }
  })

test('AC36 empty and archived sources require explicit grinder',async ({ page,shared: f }) => {
  const { shot } = copy()
  const spare = await api(page,'grinders',mill)
  let posts = 0
  page.on('request',r => { if (r.method() === 'POST' && r.url().endsWith('/api/shots')) posts++ })
  for (const archived of [false,true]) {
    if (archived) {
      await f.rated()
      await f.archive(f.g)
    }
    await f.next()
    if (archived) {
      await expect(page.getByText(shot.grinderArchivedHint.replace('{value}','13').replace('{grinder}','Mill'))).toBeVisible()
      await expect(input(page,'doseG')).toHaveValue('18')
      await checkScreen(page,'S10-R')
    }
    await expect(page.locator('select')).toHaveValue('')
    await expect(input(page,'grind')).toHaveValue('')
    await fill(page,'')
    await submit(page)
    await expect(page.locator('select')).toBeFocused()
    await expect(page.locator('.error')).toHaveText(shot.chooseGrinder)
    await expect(page.getByRole('alert')).toContainText(shot.chooseGrinder)
    expect(posts).toBe(0)
  }
  await page.locator('select').selectOption(spare.id)
  await input(page,'grind').fill('6')
  await saveShot(page)
})

for (const action of ['add','restore','refresh']) test('AC36 N recovery via '+action,async ({ page,shared: f }) => {
  const { shot,common } = copy()
  await f.rated()
  if (action !== 'refresh') await f.archive(f.g)
  await f.next()
  await input(page,'timeS').fill('27')
  await input(page,'note').fill('Keep')
  if (action === 'refresh') {
    await input(page,'grind').fill('7')
    await f.archive(f.g)
    await submit(page)
  }
  await expect(page.getByText(shot.noGrinderTitle)).toBeVisible()
  await expect(page.locator('button[type=submit]')).toBeDisabled()
  await expect(page.locator('button[type=submit]')).toHaveAccessibleDescription(shot.saveBlockedNoGrinder)
  await checkScreen(page,'S10-N-'+action)
  if (action === 'refresh') {
    await f.archive(f.g,true)
    await click(page,shot.refreshGrinders)
  } else if (action === 'restore') {
    await link(page,shot.showArchivedGrinders)
    await click(page,common.unarchive)
  } else {
    await link(page,copy().grinder.add)
    await input(page,'name').fill('New')
    await page.locator('[value=lower]').check()
    await submit(page)
  }
  await expect(page.locator('select:visible option:checked')).toHaveText(action === 'add' ? 'New' : 'Mill')
  await expect(input(page,'grind')).toHaveValue(action === 'refresh' ? '7' : '')
  if (action !== 'refresh') await input(page,'grind').fill('7')
  const id = await saveShot(page)
  expect(await personal(page,'shots/'+id)).toMatchObject({ grind: 7,doseG: 18,yieldG: 36,timeS: 27,note: 'Keep' })
})

test('AC37 stale bag refresh changes only coffee, no implicit post',async ({ page,shared: f }) => {
  await f.next()
  await fill(page)
  const expectedCoffee = { ...names,name: 'Peru' }
  const { coffeeId } = await api(f.other,'bags',{ newCoffee: expectedCoffee })
  await f.edit(f.b,{ coffeeId,expectedCoffee })
  await submit(page)
  await expect(page.getByText(copy().error.stale_bag.title)).toBeVisible()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await checkScreen(page,'S10-stale')
  await click(page,copy().error.stale_bag.reload)
  await expect(page.locator('.review')).toContainText('Peru')
  expect(await f.list()).toEqual([])
  const id = await saveShot(page)
  expect(await personal(page,'shots/'+id)).toMatchObject({ bag: { coffee: { id: coffeeId } },note: 'Typed',grind: 12 })
})

test('AC37 archived grinder draft survives switching, refresh and re-selection',async ({ page,shared: f }) => {
  const other = await api(page,'grinders',{ ...mill,name: 'Spare' })
  await f.next()
  await page.locator('select').selectOption(f.grinder.id)
  await fill(page)
  await f.archive(f.g)
  await submit(page)
  await expect(page.getByText(copy().error.archived_equipment.grinder)).toBeVisible()
  await expect(page.locator('select')).toHaveValue('')
  await expect(input(page,'grind')).toHaveValue('')
  await expect(page.getByText(copy().shot.grindFromOtherGrinder.replace('{value}','12').replace('{grinder}','Mill'))).toBeVisible()
  await checkScreen(page,'S10-archived')
  await page.locator('select').selectOption(other.id)
  await submit(page)
  await expect(input(page,'grind')).toBeFocused()
  await expect(page.locator('.error')).toContainText(copy().valid.required.split('{')[0]!)
  await f.archive(f.g,true)
  const refreshed = page.waitForResponse('**/api/grinders?active=1')
  await click(page,copy().shot.refreshGrinders)
  await refreshed
  await expect(page.locator('select')).toHaveValue(other.id)
  await page.locator('select').selectOption(f.grinder.id)
  await expect(input(page,'grind')).toHaveValue('12')
  await saveShot(page)
})

for (const which of ['coffee','bag','both']) test('AC37 archive during entry '+which,async ({ page,shared: f }) => {
  const { error,sugg } = copy()
  await f.next()
  await fill(page)
  if (which !== 'bag') await f.archive(f.c)
  if (which !== 'coffee') await f.archive(f.b)
  await submit(page)
  await expect(page.getByRole('link',{ name: sugg.openNewBag })).toBeVisible()
  if (which !== 'bag') {
    await expect(page.getByText(error.archived_equipment.coffee)).toBeVisible()
    await checkScreen(page,'S10-coffee-'+which)
    await click(page,sugg.unarchiveCoffee)
  }
  if (which !== 'coffee') {
    await expect(page.getByText(error.archived_equipment.bag)).toBeVisible()
    await f.edit(f.b,{ openedDate: '2026-02-01' })
    await click(page,sugg.unarchiveBag)
    await expect(page.getByText(sugg.changedMeanwhile)).toBeVisible()
    await click(page,sugg.unarchiveBag)
  }
  await expect(page.getByRole('alert')).toHaveCount(0)
  expect(await f.list()).toEqual([])
  const id = await saveShot(page)
  expect(await personal(page,'shots/'+id)).toMatchObject({ note: 'Typed',timeS: 20,grind: 12,doseG: 18,yieldG: 36 })
})

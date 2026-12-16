import { expect, type Page } from '@playwright/test'
import { click, copy, input, seed, select, submit, test as base } from './fixtures'
import { api, openedBag, dated, mill, names, newCoffee, setup, toast, v1 } from './support/seed'
import { checkScreen } from './support/checks'

const test = base.extend<{ editors: Awaited<ReturnType<typeof setup>> & { other: Page } }>({
  editors: async ({ page, browser, instance }, use) => {
    const records = await setup(page, instance)
    const context = await browser.newContext({ baseURL: instance.baseURL, viewport: { width: 360, height: 800 } })
    try {
      const other = await context.newPage()
      const people = await seed(other, instance, [], false)
      await select(other, people[1]!.id)
      await use({ ...records, other })
    } finally { await context.close() }
  },
})

const title = 'Traffic Kenya'
const rename = { ...v1, name: 'Peru' }
const date = '2026-12-03'
async function pick(page: Page) {
  await page.goto('/bags/new')
  await click(page, title)
  await input(page, 'roastDate').fill(date)
}
async function emptyCoffee(page: Page) {
  const bag = await api(page, 'bags', { newCoffee: { ...names, name: 'Brazil' } })
  await api(page, 'bags/' + bag.id, v1, 'DELETE')
  return 'coffees/' + bag.coffeeId
}
async function saved(page: Page, path: string, count: number) {
  await submit(page)
  await openedBag(page, path)
  expect((await api(page, path)).bags).toHaveLength(count)
}

test('AC17 X14 two sessions preserve the winner and reload with typed edits', async ({ page, editors }) => {
  const { c, other } = editors
  const { error, coffee, common } = copy()
  for (const [editor, value] of [[page, 'Ethiopia'], [other, 'Kenya']] as const) {
    await editor.goto('/' + c + '/edit')
    await input(editor, 'origin').fill(value)
  }
  await submit(page)
  await toast(page, copy().edit.saved, names.name)
  await submit(other)
  const dialog = other.getByRole('dialog')
  await expect(dialog).toHaveAccessibleName(error.stale_version.title)
  await expect(dialog).toContainText(error.stale_version.body.replace('{name}', names.name))
  await expect(dialog.locator('dt')).toHaveText(coffee.origin)
  await expect(dialog.locator('dd')).toHaveText('Kenya')
  await expect(dialog.getByRole('button')).toHaveAccessibleName(common.reload)
  await checkScreen(other, 'stale-dialog')
  expect(await api(page, c)).toMatchObject({ origin: 'Ethiopia', version: 2 })
  await click(other, common.reload)
  await expect(input(other, 'origin')).toHaveValue('Ethiopia')
  await expect(other.locator('dd')).toHaveText('Kenya')
  await input(other, 'origin').fill('Kenya')
  await submit(other)
  await toast(other, copy().edit.saved, names.name)
  expect(await api(page, c)).toMatchObject({ origin: 'Kenya', version: 3 })
})

for (const stale of [true, false]) test('AC17 grinder deleted before ' + (stale ? 'reload' : 'save'),
  async ({ page, editors: { other, g } }) => {
    await page.goto('/' + g + '/edit')
    await input(page, 'name').fill('Typed')
    if (stale) {
      await api(other, g, rename, 'PATCH')
      await submit(page)
      await expect(page.getByRole('dialog')).toContainText(copy().error.stale_version.title)
    }
    await api(other, g, { expectedVersion: stale ? 2 : 1 }, 'DELETE')
    if (stale) await click(page, copy().common.reload)
    else await submit(page)
    const dialog = page.getByRole('dialog')
    await expect(dialog).toContainText(copy().notice.deletedMeanwhile.replace('{name}', mill.name))
    await expect(dialog).not.toContainText(copy().error.stale_version.title)
    await expect(dialog.locator('dd')).toHaveText('Typed')
    await expect(dialog.getByRole('button')).toHaveAccessibleName(copy().common.back)
    await checkScreen(page, stale ? 'deleted-before-reload' : 'deleted-before-save')
    await dialog.getByRole('button').click()
    await expect(page).toHaveURL('/grinders')
    await expect(page.locator('li')).toHaveCount(0)
  })

for (const race of ['renamed', 'archived', 'deleted target', 'deleted bag']) {
  test('AC17 move onto ' + race, async ({ page, editors: { other, b, bag } }) => {
    const target = await emptyCoffee(other)
    const id = target.split('/')[1]!
    const third = await api(other, 'bags', { newCoffee: { ...names, name: 'Sumatra' } })
    await page.goto('/' + b + '/edit')
    const picker = page.locator('select')
    await picker.selectOption(id)
    await input(page, 'openedDate').fill(date)
    if (race === 'deleted target' || race === 'deleted bag') {
      await api(other, race === 'deleted target' ? target : b, v1, 'DELETE')
    } else {
      await api(other, target, rename, 'PATCH')
      if (race === 'archived') await api(other, target + '/archive', { expectedVersion: 2 })
    }
    await submit(page)
    if (race === 'deleted bag') {
      const dialog = page.getByRole('dialog')
      await expect(dialog).toContainText(copy().notice.deletedMeanwhile.replace('{name}', names.name))
      await expect(dialog.locator('dd')).toHaveText(['Traffic Brazil', date])
      return
    }
    const key = race === 'renamed' ? 'coffee_changed' : race === 'archived' ? 'coffee_archived' : 'coffee_gone'
    const current = race === 'deleted target' ? 'Traffic Brazil' : 'Traffic Peru'
    await expect(page.locator('.error')).toHaveText(copy().error[key].replace('{name}', current))
    await expect(input(page, 'openedDate')).toHaveValue(date)
    expect(await api(page, b)).toMatchObject({ version: 1, coffeeId: bag.coffeeId, openedDate: dated })
    const destination = race === 'renamed' ? id : race === 'deleted target' ? bag.coffeeId : third.coffeeId
    if (race === 'renamed') {
      await expect(picker).toHaveValue(id)
      await expect(picker.locator('option:checked')).toHaveText(current)
    } else {
      await expect(picker).toHaveValue('')
      await expect(picker.locator('option[value="' + id + '"]')).toHaveCount(0)
      await picker.selectOption(destination)
    }
    await submit(page)
    await expect(page).toHaveURL('/coffees/' + destination)
    expect(await api(page, b)).toMatchObject({ coffeeId: destination, openedDate: date, version: 2 })
  })
}

test('AC17a stale Undo refreshes only its row, still archived', async ({ page, editors: { g, other } }) => {
  await page.goto('/grinders')
  await click(page, copy().common.showArchived)
  await page.locator('li a').click()
  await click(page, copy().common.archive)
  await toast(page, copy().archive.done, mill.name)
  await api(other, g, { ...rename, expectedVersion: 2 }, 'PATCH')
  await click(page, copy().archive.undo)
  await expect(page.getByRole('alert')).toHaveText(copy().error.stale_version.action.replace('{name}', mill.name))
  await expect(page.locator('.toast')).toHaveCount(0)
  await expect(page.locator('li')).toContainText(rename.name)
  await expect(page.locator('li')).toContainText(copy().common.archivedBadge)
  await checkScreen(page, 'S9-stale-action')
  await click(page, copy().common.unarchive)
  await toast(page, copy().unarchive.done, rename.name)
})

test('AC17a stale coffee on a bag keeps dates, deleted coffee disappears from S7', async ({ page, editors }) => {
  const { b, c, other } = editors
  await api(other, c + '/archive', v1)
  await page.goto('/' + b + '/edit')
  await input(page, 'roastDate').fill(date)
  await api(other, c, { expectedVersion: 2, origin: 'Test' }, 'PATCH')
  await click(page, copy().sugg.unarchiveCoffee)
  await expect(page.getByRole('alert')).toContainText(names.name)
  await expect(input(page, 'roastDate')).toHaveValue(date)
  await click(page, copy().sugg.unarchiveCoffee)
  await toast(page, copy().unarchive.done, names.name)
  await expect(input(page, 'roastDate')).toHaveValue(date)
  const empty = await emptyCoffee(other)
  await api(other, empty + '/archive', v1)
  await page.goto('/coffees')
  await click(page, copy().common.showArchived)
  await expect(page.locator('li')).toHaveCount(2)
  await api(other, empty, { expectedVersion: 2 }, 'DELETE')
  await click(page, copy().common.unarchive)
  await expect(page.getByRole('alert')).toHaveText(copy().notice.deletedMeanwhile.replace('{name}', 'Brazil'))
  await expect(page.locator('li')).toHaveCount(1)
})

test('AC13a archive after selection and stale Unarchive and use', async ({ page, editors: { other, c } }) => {
  await pick(page)
  await api(other, c + '/archive', v1)
  await submit(page)
  await expect(page.locator('.duplicate')).toContainText(copy().coffee.unarchiveAndUse)
  await expect(input(page, 'roastDate')).toHaveValue(date)
  await checkScreen(page, 'S5-archived-race')
  await click(page, copy().coffee.unarchiveAndUse)
  await openedBag(page, c)
  expect((await api(page, c)).bags).toContainEqual(expect.objectContaining({ roastDate: date }))
  await api(other, c + '/archive', { expectedVersion: 3 })
  await newCoffee(page)
  await expect(page.locator('.duplicate')).toBeVisible()
  await api(other, c, { expectedVersion: 4, origin: 'Changed' }, 'PATCH')
  const recheck = page.waitForResponse(r => r.url().endsWith('/api/' + c) && r.request().method() === 'GET')
  await click(page, copy().coffee.unarchiveAndUse)
  await recheck
  await click(page, copy().coffee.unarchiveAndUse)
  await saved(page, c, 3)
})

for (const delayed of [false, true]) test('AC13a coffee deleted ' + (delayed ? 'before refetch' : 'before open'),
  async ({ page, editors: { c, other } }) => {
    const target = await emptyCoffee(other)
    await page.goto('/bags/new')
    await click(page, 'Traffic Brazil')
    await input(page, 'roastDate').fill(date)
    if (delayed) {
      await api(other, target + '/archive', v1)
      await page.route('**/api/' + target, async route => {
        await api(other, target, { expectedVersion: 2 }, 'DELETE')
        await route.continue()
      }, { times: 1 })
    } else await api(other, target, v1, 'DELETE')
    await submit(page)
    await expect(page.getByRole('alert')).toHaveText(copy().bag.coffeeGone.replace('{name}', 'Brazil'))
    await expect(page.locator('li')).toHaveCount(1)
    await checkScreen(page, delayed ? 'S5-gone-on-recheck' : 'S5-gone')
    await click(page, title)
    await expect(input(page, 'roastDate')).toHaveValue(date)
    await saved(page, c, 2)
  })

for (const replacement of [false,true]) test('AC13a duplicate renamed after notice, replacement ' + replacement,
  async ({ page, editors: { c, other } }) => {
    const original = (await api(page, c)).bags
    const extra = await api(other, 'bags', { newCoffee: { ...names, name: 'Colombia' } })
    await newCoffee(page)
    await input(page, 'roastDate').fill(date)
    await expect(page.locator('.duplicate')).toBeVisible()
    await api(other, c, rename, 'PATCH')
    if (replacement) await api(other, 'coffees/' + extra.coffeeId, { ...v1, ...names }, 'PATCH')
    await click(page, copy().coffee.useExisting)
    let reads = 0
    page.on('request', r => { if (r.url().endsWith('/api/coffees')) reads++ })
    await submit(page)
    await expect(input(page, 'name')).toHaveValue(names.name)
    await expect(input(page, 'roastDate')).toHaveValue(date)
    expect(reads).toBe(1)
    expect((await api(page, c)).bags.map((b: {id:string}) => b.id)).toEqual([original[0].id])
    if (replacement) {
      await click(page, copy().coffee.useExisting)
      await saved(page, 'coffees/' + extra.coffeeId, 2)
    } else {
      await expect(page.getByText(copy().bag.duplicateGone)).toBeVisible()
      await checkScreen(page, 'S5-duplicate-gone')
      await submit(page)
      await expect(page.locator('.shot-form strong')).toHaveText(names.name)
      expect(await api(page, 'coffees')).toHaveLength(3)
    }
  })

test('AC13a selected coffee renamed requires acknowledgement', async ({ page, editors: { other, c } }) => {
  await pick(page)
  await api(other, c, rename, 'PATCH')
  await submit(page)
  await expect(page.getByRole('alert')).toHaveText(copy().error.coffee_changed.replace('{name}', 'Traffic Peru'))
  await expect(input(page, 'roastDate')).toHaveValue(date)
  expect((await api(page, c)).bags).toHaveLength(1)
  await checkScreen(page, 'S5-renamed')
  await saved(page, c, 2)
})

for (const renamed of [false,true]) test('AC13a competing creation, rename during fetch ' + renamed,
  async ({ page, editors: { other } }) => {
    const draft = { ...names, name: 'Guji' }
    await newCoffee(page, draft)
    const { coffeeId } = await api(other, 'bags', { newCoffee: draft })
    const path = 'coffees/' + coffeeId
    if (renamed) await page.route('**/api/' + path, async route => {
      await api(other, path, rename, 'PATCH')
      await route.continue()
    }, { times: 1 })
    const read = page.waitForResponse(r => r.url().endsWith('/api/' + path))
    await submit(page)
    await read
    if (renamed) {
      await expect(page.getByText(copy().bag.duplicateGone)).toBeVisible()
      await expect(input(page, 'name')).toHaveValue(draft.name)
      await submit(page)
      await expect(page.locator('.shot-form strong')).toHaveText(draft.name)
      expect((await api(page, path)).bags).toHaveLength(1)
    } else {
      await expect(page.locator('.duplicate')).toContainText(draft.name)
      await click(page, copy().coffee.useExisting)
      await saved(page, path, 2)
    }
  })

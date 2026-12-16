import { randomUUID } from 'node:crypto'
import { expect } from '@playwright/test'
import { click, copy, input, seed, test } from './fixtures'
import { api, mill, names, v1 } from './support/seed'
import { checkScreen } from './support/checks'

test('AC18 X9 household screens and confirm dialog, additional states checked at interaction', async ({ page, instance }) => {
  await seed(page, instance)
  await page.goto('/')
  await expect(page.getByText(copy().home.emptyTitle)).toBeVisible()
  await checkScreen(page, 'S4-checklist')
  const key = randomUUID()
  const invalid = await api(page, 'grinders', { ...mill, maxSetting: -1 }, 'POST', 422, key)
  expect(invalid.error.details.issues).toContainEqual({ field: 'maxSetting', code: 'out_of_range' })
  expect((await api(page, 'grinders', mill, 'POST', 409, key)).error.code).toBe('idempotency_key_retired')
  expect(await api(page, 'grinders')).toEqual([])
  const grinder = await api(page, 'grinders', mill)
  const bag = await api(page, 'bags', { newCoffee: names })
  const path = 'coffees/' + bag.coffeeId
  await page.goto('/grinders')
  await expect(page.getByText(mill.name, { exact: true })).toBeVisible()
  await checkScreen(page, 'S9-list')
  await page.goto('/grinders/' + grinder.id + '/edit')
  await click(page, copy().common.delete)
  await expect(page.getByRole('dialog')).toBeVisible()
  await checkScreen(page, 'delete-confirm')
  await page.goto('/' + path)
  await expect(page.locator('li')).toHaveCount(1)
  await checkScreen(page, 'S8-detail')
  await page.locator('li a').click()
  await expect(page.getByText(copy().bagDetail.noShots)).toBeVisible()
  await page.getByRole('link', { name: copy().common.edit }).click()
  await expect(page.locator('select')).toBeVisible()
  await checkScreen(page, 'S6-bag-unlocked')
  await page.goto('/' + path + '/edit')
  await expect(input(page, 'origin')).toBeVisible()
  await checkScreen(page, 'S6-coffee')
  await api(page, path + '/archive', v1)
  await page.goto('/coffees')
  await click(page, copy().common.showArchived)
  await expect(page.locator('li')).toContainText(copy().common.archivedBadge)
  await checkScreen(page, 'S7-archived')
})

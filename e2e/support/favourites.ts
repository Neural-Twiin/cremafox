import { expect,type Page } from '@playwright/test'
import { click,copy,submit } from '../fixtures'
import { personal } from './api'
import { api,names } from './seed'

export const promote = async (page: Page,id: string,expectedFavouriteId: string | null = null) =>
  (await personal(page,'shots/'+id+'/favourite',{ expectedFavouriteId },'PUT')).favourite
export const suggest = (page: Page,id: string) => page.goto('/shots/'+id+'/suggestion')
export const make = (page: Page) => page.getByRole('button',{ name: copy().sugg.makeFavourite })
export const row = (page: Page,id: string) => page.locator('li').filter({ has: page.locator('a[href="/shots/'+id+'/rate"]') })
export const compare = (page: Page) => page.getByRole('dialog')
export const card = (page: Page) => page.locator('.favourite').first()
export const notice = () => copy().error.favourite_changed.replace('{coffee}',names.name)
export const banner = () => copy().shot.prefill.favourite.replace('{coffee}',names.name)
export const fresh = async (page: Page,coffeeId: string) =>
  (await api(page,'bags',{ coffeeId,expectedCoffee: names })).id
export async function openBag(page: Page) {
  await page.goto('/bags/new')
  await page.locator('li button').filter({ hasText: names.name }).click()
  await submit(page)
  await expect(page.getByText(banner())).toBeVisible()
}
export async function replace(page: Page,status = 200) {
  const response = page.waitForResponse('**/favourite')
  await click(page,copy().fav.replace)
  const result = await response
  expect(result.status()).toBe(status)
  return result
}

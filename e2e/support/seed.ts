import { randomUUID } from 'node:crypto'
import { expect, type Page } from '@playwright/test'
import { docker } from '../../tests/container/helpers/docker'
import { click, copy, input, seed, submit, type Instance } from '../fixtures'

export const names = { roaster: 'Traffic', name: 'Kenya' }
export const mill = { name: 'Mill', finerIs: 'lower' }
export const v1 = { expectedVersion: 1 }
export const dated = '2026-12-02'
export function seedShot(instance: Instance, personId: string, bagId: string, grinderId: string) {
  docker('exec', '-w', '/app/server', instance.container, 'node', '-e', `
    const db = require('better-sqlite3')(process.env.DATA_DIR + '/crema.sqlite', { fileMustExist: true })
    db.prepare('INSERT INTO shots (id, created_at, person_id, bag_id, grinder_id, grind, dose_g, yield_g, time_s, seq) VALUES (?, ?, ?, ?, ?, 12, 18, 36, 25, 1)')
      .run('01ARZ3NDEKTSV4RRFFQ69G5FAV', new Date().toISOString(), ...process.argv.slice(1))
    db.close()
  `, personId, bagId, grinderId)
}

export async function api(page: Page, path: string, data?: object, method = data ? 'POST' : 'GET',
  status = method === 'DELETE' ? 204 : method === 'POST' && !path.includes('/') ? 201 : 200, key = randomUUID()) {
  const result = await page.request.fetch('/api/' + path, { method, data, headers: { 'Idempotency-Key': key } })
  expect(result.status(), path).toBe(status)
  return status === 204 ? undefined : result.json()
}

export async function setup(page: Page, instance: Instance, shot = false) {
  const people = await seed(page, instance)
  const grinder = await api(page, 'grinders', mill)
  const bag = await api(page, 'bags', { newCoffee: names, openedDate: dated })
  if (shot) seedShot(instance, people[0]!.id, bag.id, grinder.id)
  return { g: 'grinders/' + grinder.id, b: 'bags/' + bag.id, c: 'coffees/' + bag.coffeeId, bag, grinder }
}

export function toast(page: Page, text: string, name: string) {
  return expect(page.locator('.toast [role=status]')).toHaveText(text.replace('{name}', name))
}

export async function newCoffee(page: Page, values = names) {
  await page.goto('/bags/new')
  await click(page, copy().bag.newCoffee)
  await input(page, 'roaster').fill(values.roaster)
  await input(page, 'name').fill(values.name)
}

export async function lost(page: Page, instance: Instance) {
  await seed(page, instance)
  const before = await api(page, 'grinders')
  await page.goto('/grinders/new')
  await input(page, 'name').fill(mill.name)
  await page.locator('[value=lower]').check()
  await page.route('**/api/grinders', async route => {
    expect((await route.fetch()).status()).toBe(201)
    await route.abort()
  }, { times: 1 })
  await submit(page)
  await expect(page.getByText(copy().create.unconfirmed)).toBeVisible()
  await expect(input(page, 'name')).toHaveValue(mill.name)
  await expect(input(page, 'name')).not.toBeEditable()
  await expect(page.locator('[value=lower]')).toBeDisabled()
  return async () => {
    await click(page, copy().common.tryAgain)
    await toast(page, copy().edit.saved, mill.name)
    const ids = before.map((g: {id: string}) => g.id)
    const added = (await api(page, 'grinders')).filter((g: {id: string}) => !ids.includes(g.id))
    expect(added).toEqual([expect.objectContaining(mill)])
  }
}

export async function openedBag(page: Page, coffeePath: string) {
  await expect(page.locator('h1')).toHaveText(copy().shot.title)
  const id = page.url().split('/').at(-3)!
  const bag = await api(page,'bags/'+id)
  expect('coffees/'+bag.coffeeId).toBe(coffeePath)
  await expect(page).toHaveURL('/bags/'+bag.id+'/shots/new')
  await expect(page.locator('.shot-form strong')).toHaveText(bag.coffee.name)
}

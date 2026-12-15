import { expect, type Page } from '@playwright/test'
import { click, copy, input, signIn, submit, test, type Instance } from './fixtures'
import { api, lost, mill, setup, toast } from './support/seed'

async function resume(page: Page, instance: Instance) {
  await expect(page.getByRole('dialog')).toContainText(copy().error.session_expired)
  await signIn(page, instance)
  await expect(page.getByRole('dialog')).toHaveCount(0)
}

test('AC19 reauthenticate over an edit without resubmitting', async ({ page, instance }) => {
  const { g } = await setup(page, instance)
  await page.goto('/' + g + '/edit')
  await input(page, 'name').fill('Typed')
  await api(page, 'auth/logout', {}, 'POST', 204)
  await submit(page)
  await resume(page, instance)
  await expect(input(page, 'name')).toHaveValue('Typed')
  expect(await api(page, g)).toMatchObject({ name: mill.name, version: 1 })
  await submit(page)
  await toast(page, copy().edit.saved, 'Typed')
  expect(await api(page, g)).toMatchObject({ name: 'Typed', version: 2 })
})

test('AC19 reauthenticate after uncertain create without thawing or retrying', async ({ page, instance }) => {
  const posts: string[] = []
  page.on('request', r => {
    if (r.method() === 'POST' && r.url().endsWith('/api/grinders')) posts.push(r.headers()['idempotency-key']!)
  })
  const retry = await lost(page, instance)
  await api(page, 'auth/logout', {}, 'POST', 204)
  await click(page, copy().common.tryAgain)
  await resume(page, instance)
  await expect(input(page, 'name')).not.toBeEditable()
  await expect(input(page, 'name')).toHaveValue(mill.name)
  expect(posts).toHaveLength(2)
  await retry()
  expect(posts).toEqual(Array(3).fill(posts[0]))
})

test('AC8a undocumented success keeps a bag frozen until an explicit retry', async ({ page, instance }) => {
  const { c } = await setup(page, instance)
  await page.goto('/bags/new')
  await page.locator('li button').click()
  await input(page, 'roastDate').fill('2026-01-01')
  const requests: object[] = []
  page.on('request', r => {
    if (r.method() === 'POST' && r.url().endsWith('/api/bags')) {
      requests.push({ key: r.headers()['idempotency-key'], body: r.postDataJSON() })
    }
  })
  await page.route('**/api/bags', async route => {
    const response = await route.fetch()
    await route.fulfill({ response, status: 202 })
  }, { times: 1 })
  await submit(page)
  await expect(page.getByText(copy().create.unconfirmed)).toBeVisible()
  await expect(input(page, 'roastDate')).not.toBeEditable()
  await click(page, copy().common.tryAgain)
  await expect(page).toHaveURL('/' + c)
  expect(requests).toEqual([requests[0], requests[0]])
  expect((await api(page, c)).bags).toHaveLength(2)
})

import { execFileSync } from 'node:child_process'
import { expect } from '@playwright/test'
import { copy, error, signIn, test } from './fixtures'
import { mountPath } from './support/instance'

test.describe('empty volume', () => {
  test.use({ instanceKind: 'fresh' })
  test('AC14.8 failed requests retain only the pathname from the URL', async ({ page, evidence }) => {
    await page.goto('/')
    await expect(page.locator('code')).toBeVisible()
    await page.route('**/probe.png?*', route => route.abort())
    const failed = page.waitForEvent('requestfailed')
    await page.evaluate(() => { new Image().src = '/probe.png?password=FakePass123!#private' })
    const request = await failed
    expect(evidence.requests).toEqual([{
      t: expect.any(Number), method: 'GET', pathname: '/probe.png', resourceType: 'image',
      errorText: request.failure()!.errorText,
    }])
  })

  test('AC1 setup at root and deep link, copy and reload without creating a database', async ({ page, instance }) => {
    const { setup, common } = copy()
    const command = 'docker compose run --rm crema crema setup'
    for (const url of ['/', '/settings']) {
      await page.goto(url)
      await expect(page.getByRole('heading')).toHaveText(setup.title)
      await expect(page.locator('input')).toHaveCount(0)
      await expect(page.locator('main > p')).toHaveText([setup.body, setup.then, setup.why])
      await expect(page.locator('p + code')).toHaveText(command)
    }
    await page.getByText(setup.copy, { exact: true }).click()
    await expect(page.getByRole('status')).toHaveText(setup.copied)
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(command)
    const health = page.waitForResponse('**/healthz')
    await page.getByText(common.reload, { exact: true }).click()
    await health
    await expect(page.getByRole('alert')).toHaveText(setup.stillNotReady)
    const files = execFileSync('docker', ['exec', instance.container, 'ls', '-A', mountPath], { encoding: 'utf8' })
    expect(files).not.toContain('crema.sqlite')
  })
})

test('AC1.5 setup_required supersedes HTTP status and login can discover setup', async ({ page, instance }) => {
  await page.route('**/healthz', r => r.fulfill({ status: 503, json: { status: 'setup_required' } }), { times: 1 })
  await page.goto('/')
  await expect(page.getByRole('heading')).toHaveText(copy().setup.title)
  await page.route('**/healthz', r => r.fulfill({ json: { status: 'ok' } }))
  await page.route('**/api/auth/login', r => r.fulfill(error(503, 'not_set_up')))
  await page.getByRole('button', { name: copy().common.reload }).click()
  await signIn(page, instance)
  await expect(page.getByRole('heading')).toHaveText(copy().setup.title)
})

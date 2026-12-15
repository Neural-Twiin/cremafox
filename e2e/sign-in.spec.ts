import { expect } from '@playwright/test'
import { copy, enterPassword, error, input, other, signIn, submit, test } from './fixtures'

test('AC2 public sign-in, password visibility, invalid credentials and double submit', async ({ page, instance }) => {
  const { signin, person } = copy()
  await page.goto('/')
  await expect(page.getByRole('heading')).toHaveText(signin.title)
  await expect(page.locator('body')).not.toContainText(instance.householdName)
  await expect(page.getByText(signin.forgot)).toBeVisible()
  const username = input(page, 'username')
  const password = input(page, 'password')
  await expect(username).toHaveAttribute('autocomplete', 'username')
  await expect(username).toHaveAttribute('autocapitalize', 'none')
  await expect(username).toHaveAttribute('autocorrect', 'off')
  await expect(password).toHaveAttribute('autocomplete', 'current-password')
  const toggle = page.getByRole('button', { name: signin.showPassword })
  for (const visible of [true, false]) {
    await toggle.click()
    await expect(toggle).toHaveAttribute('aria-pressed', String(visible))
    await expect(password).toHaveAttribute('type', visible ? 'text' : 'password')
  }
  await username.fill(instance.username)
  await password.fill('invalid')
  await submit(page)
  await expect(page.getByRole('alert')).toHaveText(copy().error.invalid_credentials)
  await enterPassword(page, instance.password)
  let logins = 0
  page.on('request', req => { if (req.url().endsWith('/api/auth/login')) logins++ })
  await page.getByRole('button', { name: signin.submit }).dblclick()
  await expect(page.getByRole('heading')).toHaveText(person.firstTitle)
  expect(logins).toBe(1)
})

test('AC2 failed login requests keep the form editable', async ({ page, instance }) => {
  await page.goto('/')
  await page.route('**/api/auth/login', r => r.abort(), { times: 1 })
  await signIn(page, instance)
  await expect(page.getByRole('alert')).toHaveText(copy().error.network)
  await page.route('**/api/auth/login', r => r.fulfill(error(500, 'internal')), { times: 1 })
  await page.getByText(copy().common.tryAgain).click()
  await expect(page.getByRole('alert')).toHaveText(copy().error.unexpected)
  await submit(page)
  await expect(page.getByRole('heading')).toHaveText(copy().person.firstTitle)
})

test('AC10 device language preference survives reload, blocked storage still works', async ({ page }) => {
  await page.goto('/')
  await page.locator('header button').click()
  await expect(page.getByRole('heading')).toHaveText(copy(other()).signin.title)
  await page.reload()
  await expect(page.getByRole('heading')).toHaveText(copy(other()).signin.title)
  await expect(page).toHaveTitle(copy(other()).app.name)
  await page.addInitScript(() => Object.defineProperty(window, 'localStorage', { get() { throw Error() } }))
  await page.reload()
  await expect(page.getByRole('heading')).toHaveText(copy().signin.title)
  await page.locator('header button').click()
  await expect(page.locator('html')).toHaveAttribute('lang', other())
})

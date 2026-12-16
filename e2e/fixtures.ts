import { writeFileSync } from 'node:fs'
import { test as base, expect, type BrowserContext, type Page, type Request } from '@playwright/test'
import { startInstance, workerLifecycle } from './support/instance'

import en from '../apps/web/src/i18n/locales/en.json' with { type: 'json' }
import fr from '../apps/web/src/i18n/locales/fr.json' with { type: 'json' }

export type Instance = Awaited<ReturnType<typeof startInstance>>
function requestFailure(request: Request, start: number) {
  return {
    t: Date.now() - start,
    method: request.method(),
    pathname: new URL(request.url()).pathname,
    resourceType: request.resourceType(),
    errorText: request.failure()!.errorText,
  }
}

export const test = base.extend<{
  instanceKind: 'fresh' | 'household'
  instance: Instance
  evidence: { requests: ReturnType<typeof requestFailure>[], lifecycle: ReturnType<typeof workerLifecycle> }
}, { lifecycle: ReturnType<typeof workerLifecycle> }>({
  lifecycle: [async ({}, use, info) => {
    if (process.env.CI) console.log(`workers=${info.config.workers} retries=${info.project.retries}`)
    await use(workerLifecycle(info.project.outputDir, info.workerIndex))
  }, { scope: 'worker' }],
  // The instance depends on this fixture so its teardown runs before attachment.
  evidence: async ({ browser, lifecycle }, use, info) => {
    const start = Date.now()
    const requests: ReturnType<typeof requestFailure>[] = []
    const observe = (context: BrowserContext) => {
      context.on('requestfailed', request => requests.push(requestFailure(request, start)))
    }
    browser.on('context', observe)
    await use({ requests, lifecycle })
    browser.off('context', observe)
    if (info.status === 'failed' || info.status === 'timedOut') {
      const name = 'failure-evidence.json'
      const path = info.outputPath(name)
      const evidence = { worker: info.workerIndex, requests, lifecycle: lifecycle.snapshot(start) }
      writeFileSync(path, JSON.stringify(evidence, null, 2))
      await info.attach(name, { path, contentType: 'application/json' })
    }
  },
  instanceKind: ['household', { option: true }],
  instance: async ({ instanceKind, evidence }, use) => {
    const instance = await startInstance({ setUp: instanceKind === 'household', lifecycle: evidence.lifecycle })
    try {
      await use(instance)
    } finally {
      instance.stop()
    }
  },
  baseURL: async ({ instance }, use) => use(instance.baseURL),
})

export const copy = (lang = test.info().project.name) => lang === 'fr' ? fr : en
export const other = (lang = test.info().project.name) => lang === 'fr' ? 'en' : 'fr'
export const error = (status: number, code: string, details = {}) =>
  ({ status, json: { error: { code, messageKey: 'error.' + code, details } } })
export const input = (page: Page, name: string) => page.locator('input[name="' + name + '"]')
export const submit = (page: Page) => page.locator('button[type=submit]').last().click()
// Playwright includes fill values in HTML report step names, even for password fields.
export async function enterPassword(page: Page, password: string) {
  await input(page, 'password').evaluate((field: HTMLInputElement, value) => {
    field.value = value
    field.dispatchEvent(new Event('input', { bubbles: true }))
  }, password)
}

export async function signIn(page: Page, instance: Pick<Instance, 'username' | 'password'>) {
  await input(page, 'username').fill(instance.username)
  await enterPassword(page, instance.password)
  await submit(page)
}
export async function first(page: Page, instance: Instance) {
  await page.goto('/')
  await signIn(page, instance)
  await expect(page.getByRole('heading')).toHaveText(copy().person.firstTitle)
}

export async function fillProfile(page: Page, name: string, language = test.info().project.name,
  ratio = '2.0', min = '25', max = '30') {
  await input(page, 'displayName').fill(name)
  await page.locator('input[value="' + language + '"]').check()
  await input(page, 'targetRatio').fill(ratio)
  await input(page, 'targetTimeMinS').fill(min)
  await input(page, 'targetTimeMaxS').fill(max)
}
export const click = (page: Page, text: string) => page.getByRole('button', { name: text, exact: true }).click()
export async function chip(page: Page, action: 'settings' | 'signout' | 'switch') {
  await page.locator('.chip').click()
  const lang = await page.locator('html').getAttribute('lang')
  await click(page, copy(lang!).menu[action])
}
export async function shell(page: Page, name: string, lang = test.info().project.name) {
  const messages = copy(lang)
  await expect(page.locator('.chip')).toHaveAccessibleName(messages.chip.label.replace('{name}', name))
  await expect(page.locator('html')).toHaveAttribute('lang', lang)
  await expect(page).toHaveTitle(messages.app.name)
  await expect(page.locator('nav a')).toHaveText(Object.values(messages.nav))
  await expect(page.locator('nav [aria-current=page]')).toHaveText(messages.nav.brew)
  await expect(page).toHaveURL(/\/$/)
}
export async function picker(page: Page) {
  await chip(page, 'switch')
  await expect(page.getByRole('heading')).toHaveText(copy().picker.title)
  await expect(page.locator('html')).toHaveAttribute('lang', test.info().project.name)
  await expect(page.locator('.chip')).toHaveCount(0)
  await expect(page.locator('header button[lang]')).toBeVisible()
}
export async function pick(page: Page, name: string) {
  await page.locator('li button').filter({ has: page.getByText(name, { exact: true }) }).first().click()
}

export async function people(page: Page): Promise<{ id: string, displayName: string, language: string }[]> {
  const response = await page.request.get('/api/people')
  expect(response.ok()).toBe(true)
  return response.json()
}
export async function session(page: Page) {
  return (await page.request.get('/api/session')).json()
}
export async function me(page: Page, id: string) {
  const response = await page.request.get('/api/me', { headers: { 'X-Crema-Person': id } })
  expect(response.ok()).toBe(true)
  return response.json()
}

export async function seed(page: Page, instance: Instance, names = ['Alex', 'Bea'], active = true) {
  const login = await page.request.post('/api/auth/login', {
    data: { username: instance.username, password: instance.password },
  })
  expect(login.ok()).toBe(true)
  for (const displayName of names) {
    const response = await page.request.post('/api/people', {
      headers: { 'Idempotency-Key': 'profile-' + names.indexOf(displayName) },
      data: { displayName, language: test.info().project.name },
    })
    expect(response.status()).toBe(201)
  }
  const list = await people(page)
  if (active) await select(page, list[0]!.id)
  return list
}
export async function select(page: Page, personId: string) {
  const result = await page.request.post('/api/session/person', {
    data: { personId, expectedRevision: (await session(page)).selectionRevision },
  })
  expect(result.ok()).toBe(true)
}

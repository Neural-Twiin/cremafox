import { expect } from '@playwright/test'
import { chip, click, copy, fillProfile, first, input, me, people, pick, picker, seed,
  select, session, shell, signIn, submit, test } from './fixtures'

test('AC8 stale PATCH cannot write either profile', async ({ page, context, instance }) => {
  const [a, b] = await seed(page, instance)
  await page.goto('/')
  await chip(page, 'settings')
  await expect(input(page, 'targetRatio')).toBeVisible()
  const second = await context.newPage()
  await second.goto('/')
  await picker(second)
  await pick(second, 'Bea')
  await shell(second, 'Bea')
  await input(page, 'targetRatio').fill('3.0')
  const patch = page.waitForResponse(r => r.request().method() === 'PATCH')
  await submit(page)
  const response = await patch
  const header = response.request().headers()['x-crema-person']
  console.log('PATCH /api/me X-Crema-Person', header, response.status(), await response.json())
  expect(header).toBe(a!.id)
  expect(response.status()).toBe(409)
  expect((await response.json()).error.code).toBe('person_mismatch')
  expect((await me(second, b!.id)).targetRatio).toBe(2)
  await expect(page.getByRole('dialog')).toContainText(copy().error.person_mismatch)
  await click(page, copy().common.reload)
  await shell(page, 'Bea')
  await select(page, a!.id)
  expect((await me(page, a!.id)).targetRatio).toBe(2)
})

for (const variant of ['success', 'read failure', 'conflict']) {
  test('AC9.1 re-select over intact draft, ' + variant, async ({ page, context, instance }) => {
    const [a] = await seed(page, instance)
    await page.goto('/')
    await chip(page, 'settings')
    const ratio = input(page, 'targetRatio')
    await ratio.fill('3.0')
    await context.clearCookies()
    await submit(page)
    const dialog = page.getByRole('dialog')
    await expect(dialog).toContainText(copy().error.session_expired)
    await expect(ratio).toHaveValue('3.0')
    let writes = 0
    const targets: string[] = []
    page.on('request', req => {
      if (req.method() === 'PATCH') writes++
      if (req.url().endsWith('/api/session/person')) targets.push(req.postDataJSON().personId)
    })
    if (variant === 'read failure') {
      await page.route('**/api/session/person', r => r.abort(), { times: 1 })
      await page.route('**/api/session', r => r.abort(), { times: 1 })
    } else if (variant === 'conflict') {
      await page.route('**/api/session/person', async r => {
        const second = await context.newPage()
        await second.goto('/')
        await picker(second)
        await pick(second, 'Bea')
        await shell(second, 'Bea')
        const response = await r.fetch()
        expect(response.status()).toBe(409)
        await r.fulfill({ response })
      }, { times: 1 })
    }
    await signIn(page, instance)
    if (variant === 'read failure') {
      await expect(dialog).toContainText(copy().error.session_unknown)
      await click(page, copy().common.tryAgain)
    }
    if (variant !== 'success') {
      if (variant === 'conflict') await expect(dialog).toContainText(copy().error.selection_changed)
      await expect(ratio).toHaveValue('3.0')
      await click(page, copy().session.continueAs.replace('{name}', 'Alex'))
    }
    await expect(dialog).toHaveCount(0)
    expect(targets).toEqual(Array(variant === 'success' ? 1 : 2).fill(a!.id))
    expect((await me(page, a!.id)).targetRatio).toBe(2)
    expect(writes).toBe(0)
    await expect(ratio).toHaveValue('3.0')
    await submit(page)
    await expect(page.getByRole('status')).toHaveText(copy().person.saved)
    expect(writes).toBe(1)
    expect((await me(page, a!.id)).targetRatio).toBe(3)
  })
}

for (const screen of ['first', 'add', 'add history', 'post-login', 'switch']) {
  test('AC9.2–5 unbound re-login ' + screen, async ({ page, context, instance }) => {
    const form = screen === 'first' || screen.startsWith('add')
    if (screen === 'first') await first(page, instance)
    else {
      await seed(page, instance, ['Alex', 'Bea'], screen !== 'post-login')
      await page.goto('/')
      if (screen !== 'post-login') await picker(page)
      if (form) await click(page, copy().picker.add)
    }
    if (form) await fillProfile(page, 'Cam')
    else await expect(page.locator('li button:enabled')).toHaveCount(2)
    await context.clearCookies()
    let reads = 0
    let picks = 0
    const keys: string[] = []
    page.on('request', r => {
      if (r.url().endsWith('/api/session/person')) picks++
      if (r.url().endsWith('/api/people')) {
        if (r.method() === 'POST') keys.push(r.headers()['idempotency-key']!)
        else reads++
      }
    })
    if (form) await submit(page)
    else await pick(page, 'Bea')
    await expect(page.getByRole('dialog')).toBeVisible()
    await signIn(page, instance)
    await expect(page.getByRole('dialog')).toHaveCount(0)
    expect(picks).toBe(form ? 0 : 1)
    expect(keys).toHaveLength(form ? 1 : 0)
    expect((await session(page)).activePersonId).toBeNull()
    if (form) await expect(input(page, 'displayName')).toHaveValue('Cam')
    if (screen === 'first') {
      expect(await people(page)).toHaveLength(0)
      await submit(page)
      await shell(page, 'Cam')
      expect(keys).toHaveLength(2)
      expect(keys[0]).toBe(keys[1])
      expect(await people(page)).toHaveLength(1)
    } else {
      if (screen === 'add') await click(page, copy().common.back)
      if (screen === 'add history') await page.goBack()
      await expect(page.getByRole('heading')).toHaveText(copy().picker.title)
      await expect(page.getByText(copy().common.back)).toHaveCount(0)
      await pick(page, 'Bea')
      await shell(page, 'Bea')
      expect(reads).toBe(1)
    }
  })
}

for (const expiry of ['on pick', 'on list refresh']) {
  test('AC9 Back from failed activation leaves picker unbound, expiry ' + expiry, async ({ page, context, instance }) => {
    await seed(page, instance, ['Alex'], false)
    await page.goto('/')
    await click(page, copy().picker.add)
    await fillProfile(page, 'Cam')
    await page.route('**/api/session/person', r => r.abort(), { times: 1 })
    await submit(page)
    await expect(page.getByRole('alert')).toContainText(copy().person.activateFailed.replace('{name}', 'Cam'))

    if (expiry === 'on list refresh') await context.clearCookies()
    await page.goBack()
    await expect(page.locator('main h1')).toHaveText(copy().picker.title)
    if (expiry === 'on pick') {
      await expect(page.locator('li button:enabled')).toHaveCount(2)
      await click(page, copy().picker.add)
      await expect(input(page, 'displayName')).toHaveValue('')
      const refresh = page.waitForResponse('**/api/people')
      await click(page, copy().common.back)
      expect((await refresh).status()).toBe(200)
      await context.clearCookies()
      await pick(page, 'Alex')
    }
    await expect(page.getByRole('dialog')).toBeVisible()
    let picks = 0
    page.on('request', r => {
      if (r.url().endsWith('/api/session/person')) picks++
    })
    await signIn(page, instance)
    await expect(page.getByRole('dialog')).toHaveCount(0)
    expect(picks).toBe(0)
    await expect(page).toHaveURL(/\/people$/)
    await expect(page.locator('li button:enabled')).toHaveCount(2)
    expect((await session(page)).activePersonId).toBeNull()
    await pick(page, 'Cam')
    await shell(page, 'Cam')
  })
}

test('AC9.6 delayed B cannot replace confirmed C', async ({ page, instance }) => {
  test.setTimeout(60000)
  const [, , c] = await seed(page, instance, ['Alex', 'Bea', 'Cam'])
  await page.goto('/')
  await picker(page)
  const pending = page.waitForRequest('**/api/session/person')
  await page.route('**/api/session/person', () => {}, { times: 1 })
  await pick(page, 'Bea')
  const held = await pending
  await expect(page.getByRole('alert')).toHaveText(copy().error.switch_unconfirmed.replace('{name}', 'Bea'), { timeout: 20000 })
  await expect(page.getByText(copy().common.back)).toHaveCount(0)
  await pick(page, 'Cam')
  await shell(page, 'Cam')
  const replay = await page.request.post(held.url(), { data: held.postDataJSON() })
  expect(replay.status()).toBe(409)
  expect((await replay.json()).error.code).toBe('selection_changed')
  expect((await session(page)).activePersonId).toBe(c!.id)
})

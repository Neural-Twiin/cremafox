import { expect, type Page } from '@playwright/test'
import { checkScreen } from './support/checks'
import { chip, click, copy, error, fillProfile, first, input, me, other, people, pick, picker,
  seed, session, shell, signIn, submit, test } from './fixtures'

test('AC3 first profile defaults, field validation and steppers', async ({ page, instance }, { project }) => {
  const { person } = copy()
  const fr = project.name === 'fr'
  await first(page, instance)
  await expect(page.getByText(person.firstBody)).toBeVisible()
  await expect(page.locator('input:checked')).toHaveValue(project.name)
  for (const lang of ['en', 'fr']) {
    await expect(page.locator('label[lang=' + lang + '] input')).toHaveValue(lang)
  }
  const ratio = input(page, 'targetRatio')
  await expect(ratio).toHaveValue(fr ? '2,0' : '2.0')
  await expect(input(page, 'targetTimeMinS')).toHaveValue('25')
  await expect(input(page, 'targetTimeMaxS')).toHaveValue('30')
  const buttons = page.locator('.ratio button')
  await buttons.last().click()
  await expect(ratio).toHaveValue(fr ? '2,1' : '2.1')
  await buttons.first().click()
  await expect(ratio).toHaveValue(fr ? '2,0' : '2.0')
  await ratio.fill('1')
  await expect(buttons.first()).toHaveAttribute('aria-disabled', 'true')
  await ratio.fill('4')
  await expect(buttons.last()).toHaveAttribute('aria-disabled', 'true')
  const invalid = [
    ['displayName', '', fr ? 'Renseignez « Nom ».' : 'Enter Name.'],
    ['displayName', 'x'.repeat(41), fr ? 'Utilisez au plus 40 caractères pour « Nom ».' : 'Use 40 characters or fewer for Name.'],
    ...['4,1', '0.9'].map(value => ['targetRatio', value, fr ? 'Saisissez un ratio de 1,0 à 4,0.' : 'Enter a ratio from 1.0 to 4.0.']),
    ['targetTimeMinS', '9', fr ? 'Saisissez une durée de départ de 10 à 60 s.' : 'Enter a start time from 10 to 60 s.'],
    ...['25', '91'].map(value => ['targetTimeMaxS', value, fr ?
      'Saisissez une durée de fin supérieure au départ, jusqu’à 90 s.' : 'Enter an end time above the start time, up to 90 s.']),
  ]
  for (const [field, value, message] of invalid) {
    await fillProfile(page, 'Alex')
    const control = input(page, field!)
    await control.fill(value!)
    await submit(page)
    await expect(page.getByRole('alert')).toHaveText(fr ? 'Corrigez 1 champ pour enregistrer.' : 'Fix 1 field to save.')
    await expect(control).toBeFocused()
    await expect(control).toHaveAttribute('aria-invalid', 'true')
    await expect(control).toHaveAccessibleDescription(message!)
  }
  await fillProfile(page, 'Alex', project.name, '2,5')
  await submit(page)
  await shell(page, 'Alex')
  for (const link of await page.locator('nav a').all()) {
    await link.click()
    await expect(link).toHaveAttribute('aria-current', 'page')
  }
})

async function settings(page: Page, lang: string, ratio: string, from: string, to: string) {
  await chip(page, 'settings')
  await expect(page.locator('header button[lang]')).toHaveCount(0)
  await expect(page.getByRole('heading')).toHaveText(copy(lang).person.editTitle)
  await expect(input(page, 'targetRatio')).toHaveValue(lang === 'fr' ? ratio.replace('.', ',') : ratio)
  await expect(input(page, 'targetTimeMinS')).toHaveValue(from)
  await expect(input(page, 'targetTimeMaxS')).toHaveValue(to)
}

test('AC4 X4 A→B→A, targets and language, no targets in C5', async ({ page, instance }, { project }) => {
  await first(page, instance)
  await fillProfile(page, 'Alex', other(), '2.5', '26', '32')
  await submit(page)
  await shell(page, 'Alex', other())
  await picker(page)
  await click(page, copy().picker.add)
  await fillProfile(page, 'Bea', project.name, '1,8', '22', '28')
  await submit(page)
  await shell(page, 'Bea')
  for (const name of ['Alex', 'Bea', 'Alex']) {
    const list = page.waitForResponse('**/api/people')
    await picker(page)
    const profiles = await (await list).json()
    expect(profiles).toHaveLength(2)
    for (const profile of profiles) expect(Object.keys(profile).sort()).toEqual(['displayName', 'id', 'language'])
    await pick(page, name)
    const lang = name === 'Alex' ? other() : project.name
    await shell(page, name, lang)
    if (name === 'Alex') await settings(page, lang, '2.5', '26', '32')
    else {
      await settings(page, lang, '1.8', '22', '28')
      await input(page, 'targetRatio').fill('2.2')
      await submit(page)
      await expect(page.getByRole('status')).toHaveText(copy().person.saved)
    }
  }
})

test('AC5 AC10 reload, logout failure, remembered profile and expired logout', async ({ page, instance }, { project }) => {
  await first(page, instance)
  await fillProfile(page, 'Alex', other())
  await submit(page)
  await shell(page, 'Alex', other())
  const { activePersonId } = await session(page)
  await page.reload()
  await shell(page, 'Alex', other())
  await page.route('**/api/auth/logout', r => r.abort(), { times: 1 })
  await chip(page, 'signout')
  await expect(page.getByRole('alert')).toContainText(copy(other()).error.network)
  await chip(page, 'signout')
  await expect(page.getByRole('heading')).toHaveText(copy().signin.title)
  await signIn(page, instance)
  await shell(page, 'Alex', other())
  await page.context().clearCookies()
  await chip(page, 'signout')
  await expect(page.getByRole('heading')).toHaveText(copy().signin.title)
  await expect(page.locator('html')).toHaveAttribute('lang', project.name)
  await expect(page.getByRole('dialog')).toHaveCount(0)
  expect(await page.evaluate(() => localStorage.getItem('crema.lastPersonId'))).toBe(activePersonId)
})

for (const fault of ['session', 'people', 'abort', 'lost', 'read', 'list401', 'pick401', 'read401', '404']) {
  test('AC5.6 AC16.11 remembered boot ' + fault, async ({ page, instance }) => {
    const [a] = await seed(page, instance, ['Alex', 'Bea'], fault === 'list401')
    await page.addInitScript(id => localStorage.setItem('crema.lastPersonId', id), a!.id)
    const expired = error(401, 'unauthenticated')
    let picks = 0
    let reads = 0
    await page.route('**/api/session', r => {
      reads++
      if ((fault === 'session' && reads === 1) || (fault === 'read' && reads === 2)) return r.abort()
      if (fault === 'read401' && reads === 2) return r.fulfill(expired)
      return r.continue()
    })
    if (fault === 'people') await page.route('**/api/people', r => r.abort(), { times: 1 })
    if (fault === 'list401') await page.route('**/api/people', r => r.fulfill(expired))
    await page.route('**/api/session/person', async r => {
      if (++picks !== 1) return r.continue()
      if (fault === '404') return r.fulfill(error(404, 'not_found'))
      if (fault === 'pick401') return r.fulfill(expired)
      if (fault === 'lost' || fault === 'read') await r.fetch()
      if (['lost', 'read', 'abort', 'read401'].includes(fault)) return r.abort()
      return r.continue()
    })
    await page.goto('/')
    if (fault.endsWith('401')) {
      await expect(page.getByRole('heading')).toHaveText(copy().signin.title)
      await expect(page.getByRole('dialog')).toHaveCount(0)
      expect(picks).toBe(fault === 'list401' ? 0 : 1)
      expect(await page.evaluate(() => localStorage.getItem('crema.lastPersonId'))).toBe(a!.id)
      return
    }
    if (['session', 'people', 'read'].includes(fault)) {
      await expect(page.getByRole('heading')).toHaveText(copy().boot['unreachable.title'])
      await click(page, copy().common.tryAgain)
    }
    if (fault === 'abort' || fault === '404') {
      await expect(page.getByRole('heading')).toHaveText(copy().picker.title)
      expect(picks).toBe(1)
      if (fault === '404') {
        expect(await page.evaluate(() => localStorage.getItem('crema.lastPersonId'))).toBeNull()
        return
      }
      await expect(page.getByRole('alert')).toHaveText(copy().error.switch_unconfirmed.replace('{name}', 'Alex'))
      await pick(page, 'Alex')
    }
    await shell(page, 'Alex')
    expect(picks).toBe(fault === 'abort' ? 2 : 1)
  })
}

test('AC6 AC16.11 sorted picker, missing profile and sign out', async ({ page, instance }, { project }) => {
  await seed(page, instance, ['Émile', 'Zoé', 'Alex'], false)
  await page.goto('/')
  await expect(page.getByText(copy().picker.household.replace('{household}', instance.householdName))).toBeVisible()
  await expect(page.locator('.people button span:nth-child(2)')).toHaveText(['Alex', 'Émile', 'Zoé'])
  await expect(page.locator('.avatar')).toHaveText(['A', 'É', 'Z'])
  await expect(page.locator('.badge')).toHaveText(Array(3).fill(project.name.toUpperCase()))
  await page.route('**/api/session/person', r => r.fulfill(error(404, 'not_found')))
  await pick(page, 'Zoé')
  await expect(page.getByRole('alert')).toHaveText(copy().error.person_not_found)
  await click(page, copy().menu.signout)
  await expect(page.getByRole('heading')).toHaveText(copy().signin.title)
})

test('AC6.7-8 Back reads the session and rejects stale selection', async ({ page, context, instance }) => {
  await first(page, instance)
  await fillProfile(page, 'Alex', other())
  await submit(page)
  await shell(page, 'Alex', other())
  let picks = 0
  page.on('request', req => { if (req.url().endsWith('/api/session/person')) picks++ })
  await picker(page)
  await page.locator('header button[lang]').click()
  await expect(page.getByRole('heading')).toHaveText(copy(other()).picker.title)
  await page.locator('header button[lang]').click()
  const check = page.waitForRequest('**/api/session')
  await click(page, copy().common.back)
  await check
  await shell(page, 'Alex', other())
  await picker(page)
  const second = await context.newPage()
  await second.goto('/')
  await picker(second)
  await click(second, copy().picker.add)
  await fillProfile(second, 'Bea')
  await submit(second)
  await shell(second, 'Bea')
  await click(page, copy().common.back)
  await expect(page.getByRole('alert')).toHaveText(copy().error.selection_changed)
  await expect(page.getByText(copy().common.back)).toHaveCount(0)
  expect(picks).toBe(0)
  await pick(page, 'Alex')
  await shell(page, 'Alex', other())
})

test('AC7 editing all settings, 422, network and 500, reload', async ({ page, instance }) => {
  await seed(page, instance)
  await page.goto('/')
  await chip(page, 'settings')
  await fillProfile(page, 'New', other(), '2.7', '24', '33')
  for (const failure of ['422', 'network', '500']) {
    await page.route('**/api/me', r => failure === 'network' ? r.abort() : r.fulfill(
      failure === '500' ? error(500, 'internal') :
        error(422, 'validation_failed', { issues: [{ field: 'targetRatio', code: 'out_of_range' }] })), { times: 1 })
    await submit(page)
    if (failure === '422') {
      await expect(input(page, 'targetRatio')).toHaveAccessibleDescription(/1[.,]0.*4[.,]0/)
    } else await expect(page.getByRole('alert')).toHaveText(copy().error[failure === '500' ? 'unexpected' : 'network'])
    await expect(input(page, 'displayName')).toHaveValue('New')
    await expect(page.getByRole('status')).toHaveCount(0)
  }
  await submit(page)
  await expect(page.getByRole('status')).toHaveText(copy(other()).person.saved)
  await expect(page.locator('html')).toHaveAttribute('lang', other())
  await page.reload()
  await shell(page, 'New', other())
  await settings(page, other(), '2.7', '24', '33')
})

for (const fault of ['abort', 'lost', 'conflict', 'expired']) {
  test('AC16.1/1b/1c/10 separate activation ' + fault, async ({ page, instance, context }) => {
    if (fault === 'conflict') {
      await seed(page, instance, ['Bea'], false)
      await page.goto('/')
      await click(page, copy().picker.add)
    } else await first(page, instance)
    let creates = 0
    const picks: number[] = []
    page.on('request', req => {
      if (req.method() === 'POST' && req.url().endsWith('/api/people')) creates++
      if (req.url().endsWith('/api/session/person')) picks.push(req.postDataJSON().expectedRevision)
    })
    await page.route('**/api/session/person', async r => {
      if (fault === 'conflict') {
        const otherPage = await context.newPage()
        await otherPage.goto('/')
        await pick(otherPage, 'Bea')
        await shell(otherPage, 'Bea')
        const response = await r.fetch()
        expect(response.status()).toBe(409)
        return r.fulfill({ response })
      }
      if (fault === 'lost') await r.fetch()
      await r.abort()
    }, { times: 1 })
    await fillProfile(page, 'Alex')
    await submit(page)
    if (fault !== 'lost') {
      await expect(page.getByRole('alert')).toContainText(copy().person.activateFailed.replace('{name}', 'Alex'))
      await expect(page.locator('button[type=submit]')).toHaveCount(0)
      if (fault === 'expired') await context.clearCookies()
      await click(page, copy().common.tryAgain)
      if (fault === 'expired') await signIn(page, instance)
    }
    await shell(page, 'Alex')
    expect(creates).toBe(1)
    expect(picks).toEqual(fault === 'lost' ? [0] : fault === 'expired' ? [0, 0, 0] : [0, fault === 'conflict' ? 1 : 0])
    expect((await people(page)).filter(p => p.displayName === 'Alex')).toHaveLength(1)
  })
}

for (const fault of ['lost', 'undelivered', '500', '422', 'edit', 'reload', 'listFailed', 'list401']) {
  test('AC16.2-4/6-9 create ' + fault, async ({ page, instance }) => {
    await first(page, instance)
    await fillProfile(page, 'Alex', undefined, '2.6', '21', '29')
    const requests: { key: string, body: string }[] = []
    const ids: string[] = []
    let reads = 0
    await page.route('**/api/people', async r => {
      const request = r.request()
      if (request.method() === 'GET') {
        if (++reads === 1 && fault === 'listFailed') return r.abort()
        if (fault === 'list401' && reads === 1) return r.fulfill(error(401, 'unauthenticated'))
        return r.continue()
      }
      requests.push({ key: request.headers()['idempotency-key']!, body: request.postData()! })
      if (requests.length === 1) {
        if (fault === '422') return r.fulfill(error(422, 'validation_failed', {
          issues: [{ field: 'targetRatio', code: 'out_of_range' }],
        }))
        if (['undelivered', 'edit', 'listFailed', 'list401'].includes(fault)) return r.abort()
      }
      const response = await r.fetch()
      ids.push((await response.json()).id)
      if (requests.length > 1) return r.fulfill({ response })
      if (fault === '500') return r.fulfill(error(500, 'internal'))
      return r.abort()
    })
    await submit(page)
    if (fault === '422') await expect(input(page, 'targetRatio')).toHaveAttribute('aria-invalid', 'true')
    else {
      const warning = page.getByText(copy().person.createUnconfirmed, { exact: true })
      await expect(warning).toBeVisible()
      if (fault === 'list401') {
        await signIn(page, instance)
        await expect(page.getByRole('dialog')).toHaveCount(0)
      } else await expect(warning).toBeFocused()
      if (fault === 'listFailed' || fault === 'list401') {
        await expect(page.getByRole('button', { name: copy().person.reloadList })).toBeVisible()
        await expect(page.locator('body')).not.toContainText(copy().error.network)
        await expect(page.getByRole('alert').filter({ hasText: copy().person.listUnavailable })).toBeVisible()
        if (fault === 'listFailed') await checkScreen(page, 'list-unavailable')
        await click(page, copy().person.reloadList)
      }
      await expect(page.locator('section ul')).toHaveCount(1)
      await expect(page.locator('section li')).toHaveText(ids.length ? ['Alex'] : [])
      expect(reads).toBe(fault.startsWith('list') ? 2 : 1)
      expect(requests).toHaveLength(1)
      await expect(page.locator('body')).not.toContainText(copy().error.network)
      await expect(page.getByRole('status')).toHaveCount(0)
      await expect(input(page, 'displayName')).toBeEditable()
      await expect(input(page, 'targetRatio')).toHaveValue('2.6')
    }
    if (fault === 'reload') {
      const storage = await page.evaluate(() => [Object.keys(localStorage), Object.keys(sessionStorage)])
      expect(storage[0]!.filter(k => k.startsWith('crema.') && !['crema.deviceLanguage', 'crema.lastPersonId'].includes(k))).toEqual([])
      expect(storage[1]!.filter(k => k.startsWith('crema.'))).toEqual([])
      await page.reload()
      await expect(page.getByRole('heading')).toHaveText(copy().picker.title)
      await pick(page, 'Alex')
    } else {
      const edited = fault === 'edit' || fault === '422'
      if (edited) await input(page, 'targetRatio').fill('2.4')
      await submit(page)
      await shell(page, 'Alex')
      expect(requests).toHaveLength(2)
      if (edited) expect(requests[0]!.key).not.toBe(requests[1]!.key)
      else expect(requests[0]).toEqual(requests[1])
      if (['edit', 'lost'].includes(fault)) console.log(fault, requests)
      if (fault === 'undelivered') {
        const replay = await page.request.post('/api/people', {
          headers: { 'Idempotency-Key': requests[0]!.key, 'Content-Type': 'application/json' }, data: requests[0]!.body,
        })
        expect(replay.status()).toBe(200)
        ids.push((await replay.json()).id)
      }
    }
    await shell(page, 'Alex')
    expect(new Set(ids).size).toBe(1)
    expect(await people(page)).toHaveLength(1)
    expect(await me(page, ids[0]!)).toMatchObject({ targetTimeMinS: 21, targetTimeMaxS: 29,
      targetRatio: ['edit', '422'].includes(fault) ? 2.4 : 2.6 })
  })
}

test('AC16.5 two devices create distinct Alex profiles', async ({ page, browser, instance }, { project }) => {
  const second = await browser.newPage({ ...project.use, baseURL: instance.baseURL })
  try {
    await Promise.all([first(page, instance), first(second, instance)])
    await fillProfile(page, 'Alex', undefined, '2.2')
    await fillProfile(second, 'Alex', undefined, '2.8')
    await Promise.all([submit(page), submit(second)])
    await Promise.all([shell(page, 'Alex'), shell(second, 'Alex')])
    expect((await people(page)).map(p => p.displayName)).toEqual(['Alex', 'Alex'])
    for (const device of [page, second]) {
      const { activePersonId } = await session(device)
      expect((await me(device, activePersonId)).targetRatio).toBe(device === page ? 2.2 : 2.8)
    }
  } finally {
    await second.close()
  }
})

test('AC16.13 plain HTTP LAN sign-in and first creation without randomUUID', async ({ page, instance }) => {
  const sessionURL = instance.lanURL + '/api/session'
  const errors: { url: string, text: string, beforeLogin: boolean }[] = []
  const pageErrors: Error[] = []
  let loginSent = false
  page.on('request', request => {
    if (request.method() === 'POST' && request.url() === instance.lanURL + '/api/auth/login') loginSent = true
  })
  page.on('console', message => {
    if (message.type() === 'error') {
      errors.push({ url: message.location().url, text: message.text(), beforeLogin: !loginSent })
    }
  })
  page.on('pageerror', error => pageErrors.push(error))
  const bootSession = page.waitForResponse(sessionURL)
  await page.goto(instance.lanURL)
  expect(await page.evaluate(() => [window.isSecureContext, typeof crypto.randomUUID])).toEqual([false, 'undefined'])
  const anonymous = await bootSession
  expect(loginSent).toBe(false)
  expect(anonymous.request().method()).toBe('GET')
  expect(anonymous.status()).toBe(401)
  expect('cookie' in await anonymous.request().allHeaders()).toBe(false)
  await signIn(page, instance)
  await expect(page.getByRole('heading')).toHaveText(copy().person.firstTitle)
  await fillProfile(page, 'Alex')
  const creation = page.waitForResponse(r => r.url().endsWith('/api/people') && r.request().method() === 'POST')
  await submit(page)
  const response = await creation
  expect(response.status()).toBe(201)
  expect(response.request().headers()['idempotency-key']).toMatch(/^[0-9a-f]{32}$/)
  await shell(page, 'Alex')
  const session = await page.request.get(sessionURL)
  expect((await session.json()).activePersonId).toBe((await response.json()).id)
  expect(loginSent).toBe(true)
  expect(pageErrors).toEqual([])
  expect(errors).toEqual([{ url: sessionURL, text: expect.stringContaining('401'), beforeLogin: true }])
})

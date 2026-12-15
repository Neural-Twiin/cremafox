import { expect, test } from 'vitest'
import { hashPassword, verifyPassword } from '../src/auth/password'
import { loginQueue } from '../src/auth/login-queue'
import { day, digest } from '../src/auth/session'
import { sessions } from '../src/persistence/schema'
import { api, cookieOf, credentials, failure, secret } from './fixtures/api'

const login = '/api/auth/login'
const session = '/api/session'
const summary = { household: { name: 'Maison' }, activePersonId: null, selectionRevision: 0 }

test('AC20b scrypt production parameters and dummy verification', async () => {
  const hash = await hashPassword(credentials.password)
  expect(hash).toMatch(/^scrypt\$32768\$8\$3\$[\w+/]{22}==\$[\w+/]{43}=$/)
  expect(await verifyPassword(credentials.password, hash)).toBe(true)
  expect(await verifyPassword('wrong', hash)).toBe(false)
  expect(await verifyPassword(credentials.password)).toBe(false)
})

test('AC20 login, cookie attributes, hashed tokens, logout and revocation', async () => {
  const { db, request } = await api()
  for (const [url, headers, secure] of [
    [login, {}, false], ['https://example.org' + login, {}, true], [login, { 'X-Forwarded-Proto': 'https' }, true],
  ] as const) {
    const response = await request(url, '', credentials, headers)
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual(summary)
    const header = response.headers.get('set-cookie')!
    for (const part of ['crema_session=', 'HttpOnly','SameSite=Lax','Path=/','Max-Age=2592000']) expect(header).toContain(part)
    expect(header.includes('Secure')).toBe(secure)
    const cookie = cookieOf(response)
    const token = decodeURIComponent(cookie.slice('crema_session='.length)).split('.')[0]!
    const rows = db.select().from(sessions).all()
    expect(rows[0]?.tokenHash).toBe(digest(token))
    expect(JSON.stringify(rows)).not.toContain(token)
    expect(await (await request(session, cookie)).json()).toEqual(summary)
    const logout = await request('/api/auth/logout', cookie, {})
    expect(logout.status).toBe(204)
    expect(logout.headers.get('set-cookie')).toContain('Max-Age=0')
    expect(db.select().from(sessions).all()).toEqual([])
    await failure(await request(session, cookie), 401, 'unauthenticated')
  }
  for (const data of [{}, { username: 4 }, { ...credentials, password: null }]) {
    expect((await request(login, '', data)).status).toBe(422)
  }
}, 15000)

test('AC20 login queue permits one verifier and 20 waiting', async () => {
  const queue = loginQueue()
  const pending = Array.from({ length: 21 }, () => queue(async () => true))
  await expect(queue(async () => true)).rejects.toMatchObject({ code: 'too_many_attempts' })
  await Promise.all(pending)
})

test('AC20 AC24 indistinguishable failures, no secrets in logs on success, refusal or 500', async () => {
  const logs: string[] = []
  const { app, request, signIn } = await api({ log: line => logs.push(line) })
  app.get('/api/throw', c => { throw new Error(c.req.header('Cookie') + credentials.password + secret) })
  for (const bad of [{ ...credentials, password: 'wrong' }, { ...credentials, username: 'unknown' }]) {
    await failure(await request(login, '', bad), 401, 'invalid_credentials')
  }
  const cookie = await signIn()
  await failure(await request('/api/throw', cookie), 500, 'internal')
  expect(logs.join()).toContain('http.internal')
  for (const value of [cookie, cookie.split('=')[1]!.split('.')[0]!, credentials.password, secret]) {
    expect(logs.join()).not.toContain(value)
  }
}, 15000)

test('AC20a renewal updates cookie and DB together, inclusive expiry boundary', async () => {
  let time = Date.now()
  const { db, signIn, request } = await api({ now: () => time })
  const cookie = await signIn()
  const expiry = () => db.select().from(sessions).get()!.expiresAt
  const initial = expiry()
  time += day / 2
  const early = await request(session, cookie)
  expect(early.status).toBe(200)
  expect(early.headers.has('set-cookie')).toBe(false)
  expect(expiry()).toBe(initial)
  time += 13 * day / 24
  const renewal = await request(session, cookie)
  expect(renewal.status).toBe(200)
  expect(renewal.headers.get('set-cookie')).toContain('Max-Age=2592000')
  expect(expiry()).toBe(new Date(time + 30 * day).toISOString())
  time = Date.parse(initial) + day
  expect((await request(session, cookieOf(renewal))).status).toBe(200)
  for (const offset of [0,1]) {
    db.delete(sessions).run()
    const fresh = await signIn()
    time = Date.parse(expiry()) + offset
    const response = await request(session, fresh)
    if (offset === 0) {
      expect(response.status).toBe(200)
      expect(response.headers.has('set-cookie')).toBe(true)
    } else {
      await failure(response, 401, 'unauthenticated')
      expect(db.select().from(sessions).all()).toEqual([])
    }
  }
}, 15000)

test('AC21 session before media type, size and JSON object validation', async () => {
  const { signIn, app } = await api()
  const cookie = await signIn()
  for (const method of ['POST','PATCH','PUT','DELETE']) {
    await failure(await app.request('/api/nope', { method }), 401, 'unauthenticated')
    await failure(await app.request('/api/nope', { method, headers: { cookie } }), 415, 'unsupported_media_type')
    const headers = { cookie, 'content-type': 'application/json; charset=utf-8' }
    await failure(await app.request('/api/nope', { method, headers, body: 'é'.repeat(8193) }), 413, 'payload_too_large')
    for (const body of ['{','null','[]','1','"str"']) {
      await failure(await app.request('/api/nope', { method, headers, body }), 400, 'invalid_json')
    }
  }
})

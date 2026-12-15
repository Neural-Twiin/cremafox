import { resolve } from 'node:path'
import { expect } from 'vitest'
import { createApp } from '../../src/app'
import { hashPassword } from '../../src/auth/password'
import { createSetupDb } from './db'
import { login } from './entities'

export const secret = 'test'.repeat(10)
export const credentials = { username: login.username, password: 'example password' }
export const staticRoot = resolve(import.meta.dirname, 'web')
const hash = hashPassword(credentials.password)
export async function api(options: Partial<Parameters<typeof createApp>[0]> = {}) {
  const db = await hash.then(passwordHash => createSetupDb(undefined, undefined, { ...login, passwordHash }))
  const app = createApp({ db, staticRoot, secret, ...options })
  return { db, app, ...client(app) }
}

export const cookieOf = (response: Response) => response.headers.get('set-cookie')!.split(';')[0]!
export function client(app: ReturnType<typeof createApp>) {
  function request(path: string, cookie = '', body?: unknown, headers: Record<string,string> = {},
    method = body === undefined ? 'GET' : 'POST') {
    return app.request(path, { method, headers: { cookie, 'Content-Type': 'application/json', ...headers },
      body: JSON.stringify(body) })
  }
  async function signIn(input = credentials) {
    const response = await request('/api/auth/login', '', input)
    expect(response.status).toBe(200)
    return cookieOf(response)
  }
  return { request, signIn }
}
export async function failure(response: Response, status: number, code: string, details: object = {}) {
  expect(response.status).toBe(status)
  expect(await response.json()).toEqual({ error: { code, messageKey: 'error.' + code, details } })
}

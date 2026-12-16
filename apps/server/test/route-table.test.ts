import { expect, test } from 'vitest'
import { day } from '../src/auth/session'
import { createApp } from '../src/app'
import { api, client, failure, staticRoot } from './fixtures/api'

test('AC19 X11 every API handler in both modes requires a live session except POST login', async () => {
  let time = Date.now()
  const ready = await api({ now: () => time })
  const empty = await api({ db: null })
  const loggedOut = await ready.signIn()
  const expired = await ready.signIn()
  expect((await ready.request('/api/auth/logout', loggedOut, {})).status).toBe(204)
  time += 29 * day
  const live = await ready.signIn()
  const rotated = createApp({ db: ready.db, staticRoot, secret: 'rotated'.repeat(6), now: () => time })
  const bad = await client(rotated).signIn()
  // A live row with the wrong signature and an expired row still present at the first request.
  time += 2 * day
  for (const { app, request } of [ready, empty]) {
    const routes = new Set(app.routes.filter(r => r.method !== 'ALL' && r.path.startsWith('/api'))
      .map(r => r.method + ' ' + r.path))
    expect(routes.size).toBe(37)
    for (const route of ['GET /api/open-bags','GET /api/next-shot','GET /api/shots','GET /api/shots/:id',
      'POST /api/shots','PUT /api/shots/:id/rating','PUT /api/shots/:id/favourite',
      'GET /api/favourites','GET /api/favourites/history']) expect(routes.has(route)).toBe(true)
    for (const expected of ['POST /api/auth/login','POST /api/auth/logout','GET /api/session',
      'POST /api/session/person','GET /api/people','POST /api/people','GET /api/me','PATCH /api/me']) {
      expect(routes.has(expected)).toBe(true)
    }
    for (const path of ['/api','/api/','/api/nope','/api/auth/login/','/api/auth/login']) {
      for (const method of ['GET','POST']) routes.add(method + ' ' + path)
    }
    for (const route of routes) for (const cookie of ['', bad, loggedOut, expired]) {
      const [method, path] = route.split(' ') as [string,string]
      const response = await request(path.replace(/:[^/]+/g, 'x'), cookie,
        ['GET','HEAD'].includes(method) ? undefined : {}, {}, method)
      if (route === 'POST /api/auth/login') expect(response.status).toBe(app === ready.app ? 422 : 503)
      else await failure(response, 401, 'unauthenticated')
    }
    for (const [path, mime] of [['/','text/html'], ['/healthz','application/json']] as const) {
      const response = await request(path)
      expect(response.status).toBe(200)
      expect(response.headers.get('content-type')).toContain(mime)
    }
  }
  await failure(await ready.request('/api/nope', live), 404, 'not_found')
})

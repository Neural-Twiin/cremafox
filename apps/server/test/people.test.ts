import { expect, test } from 'vitest'
import { eq, sql } from 'drizzle-orm'
import type { Session } from '../src/auth/session'
import { day } from '../src/auth/session'
import { connect, open } from '../src/persistence/open'
import { people, sessions } from '../src/persistence/schema'
import { api, failure } from './fixtures/api'
import { id } from './fixtures/entities'

function personType(session: Session) {
  // @ts-expect-error personal routes must use requireActivePerson
  return session.activePersonId
}
void personType

const a = { displayName: 'Ann', language: 'fr' }
const b = { displayName: 'Ben', language: 'en' }
const targets = { targetRatio: 2.5, targetTimeMinS: 20, targetTimeMaxS: 28 }
const defaults = { targetRatio: 2, targetTimeMinS: 25, targetTimeMaxS: 30 }
async function tabs() {
  let hook: (() => void) | undefined
  let time = Date.now()
  const { request, signIn, db } = await api({
    now: () => time, beforeSelect: () => hook?.(), beforeWrite: () => hook?.(),
  })
  const cookie = await signIn()
  const create = (data: object, key = id()) => request('/api/people', cookie, data, { 'Idempotency-Key': key })
  const list = () => request('/api/people', cookie)
  const select = (personId: string, expectedRevision: unknown, device = cookie) =>
    request('/api/session/person', device, { personId, expectedRevision })
  const session = (device = cookie) => request('/api/session', device)
  const me = (person: string, changes?: object, device = cookie) =>
    request('/api/me', device, changes, { 'X-Crema-Person': person }, changes ? 'PATCH' : 'GET')
  function race(activePersonId: string) {
    hook = () => {
      hook = undefined
      const other = connect(open(db.$client.name, false))
      try {
        const hash = db.select().from(sessions).get()!.tokenHash
        other.update(sessions).set({ activePersonId, selectionRevision: sql`selection_revision + 1` })
          .where(eq(sessions.tokenHash, hash)).run()
      } finally { other.$client.close() }
    }
  }
  async function add(data: typeof a, key?: string) {
    const response = await create(data, key)
    expect(response.status).toBe(201)
    const row = await response.json()
    expect(row).toEqual({ id: expect.any(String), displayName: data.displayName, language: data.language })
    return row.id as string
  }
  return { request, cookie, add, create, list, select, session, me, signIn, race,
    rows: () => db.select().from(people).all(), advance: () => { time += 2 * day } }
}

test('AC22.1–4,9 profiles isolate preferences across switches and devices', async () => {
  const { add, list, select, me, session, signIn } = await tabs()
  const A = await add({ ...a, ...targets })
  const B = await add(b)
  expect(await (await list()).json()).toEqual([{ id: A, ...a }, { id: B, ...b }])
  const household = { name: 'Maison' }
  expect(await (await session()).json()).toEqual({ household, activePersonId: null, selectionRevision: 0 })
  const pick = { activePersonId: A, selectionRevision: 1 }
  expect(await (await select(A, 0)).json()).toEqual(pick)
  expect(await (await session()).json()).toEqual({ household, ...pick })
  expect(await (await me(A)).json()).toEqual({ id: A, ...a, ...targets,
    householdId: expect.any(String), createdAt: expect.any(String) })
  expect((await me(A, { targetRatio: 3 })).status).toBe(200)
  await select(B, 1)
  expect(await (await me(B)).json()).toMatchObject({ ...b, ...defaults })
  expect((await me(B, { language: 'fr' })).status).toBe(200)
  await select(A, 2)
  const second = await signIn()
  await select(B, 0, second)
  expect(await (await me(A)).json()).toMatchObject({ ...a, ...targets, targetRatio: 3 })
  expect(await (await me(B, undefined, second)).json()).toMatchObject({ ...b, ...defaults, language: 'fr' })
})

test('AC22.5–7 invalid selection, validation, rename and no writes by id', async () => {
  const { add, select, session, me, list, request, cookie } = await tabs()
  const A = await add({ ...a, ...targets })
  await failure(await me(A), 409, 'no_active_person')
  await failure(await select(id(), 0), 404, 'not_found')
  for (const value of [undefined, '0', -1, 1.5, 2**54]) expect((await select(A, value)).status).toBe(422)
  expect(await (await session()).json()).toMatchObject({ activePersonId: null, selectionRevision: 0 })
  await select(A, 0)
  expect((await me(A, { displayName: 'Alex' })).status).toBe(200)
  expect(await (await list()).json()).toEqual([{ id: A, ...a, displayName: 'Alex' }])
  const before = await (await me(A)).json()
  await failure(await me(A, { targetTimeMaxS: 20 }), 422, 'validation_failed',
    { issues: [{ field: 'targetTimeMaxS', code: 'out_of_range' }] })
  for (const field of ['displayName','id','householdId','createdAt','foo']) {
    expect((await me(A, { [field]: 'x'.repeat(41) })).status).toBe(422)
  }
  for (const method of ['PATCH','PUT','DELETE']) {
    await failure(await request('/api/people/' + A, cookie, {}, {}, method), 404, 'not_found')
  }
  expect(await (await me(A)).json()).toEqual(before)
})

test('AC22.8 cross-tab and second writer between guard and transaction', async () => {
  const { add, select, me, race, rows, cookie, request, session } = await tabs()
  const A = await add(a)
  const B = await add(b)
  const before = rows()
  await select(A, 0)
  await select(B, 1)
  for (const response of [await me(A), await me(A, { targetRatio: 3.5 })]) {
    await failure(response, 409, 'person_mismatch', { activePersonId: B })
  }
  await failure(await request('/api/me', cookie), 400, 'person_required')
  await failure(await me('invalid'), 400, 'person_required')
  expect((await me(B)).status).toBe(200)
  await select(A, 2)
  race(B)
  await failure(await me(A, { targetRatio: 3.5 }), 409, 'person_mismatch', { activePersonId: B })
  expect(await (await session()).json()).toMatchObject({ activePersonId: B })
  expect(rows()).toEqual(before)
})

test('AC22.10 idempotent creation, concurrent retries, validation order and private replay', async () => {
  const { add, create, select, me, session, rows, request, cookie } = await tabs()
  const K = id()
  const A = await add(a, K)
  const invalid = { ...a, displayName: 'x'.repeat(41) }
  async function replay(draft: object) {
    const result = await create(draft, K)
    expect(result.status).toBe(200)
    expect(await result.json()).toEqual({ ...a, id: A })
  }
  for (const draft of [a,b,invalid]) await replay(draft)
  const K2 = id()
  expect((await create(invalid, K2)).status).toBe(422)
  expect(rows()).toHaveLength(1)
  const B = await add(b, K2)
  await select(A, 0)
  await me(A, { targetRatio: 3.5 })
  await select(B, 1)
  await replay(a)
  expect(await (await session()).json()).toMatchObject({ activePersonId: B })
  const K3 = id()
  const [first, second] = await Promise.all([create(a, K3), create(a, K3)])
  expect([first.status, second.status].sort()).toEqual([200, 201])
  expect(await first.json()).toEqual(await second.json())
  for (const result of [await request('/api/people', cookie, a), await create(a,'x'), await create(a,'x'.repeat(65))]) {
    await failure(result, 400, 'idempotency_key_required')
  }
  expect(rows()).toHaveLength(3)
})

test('AC22.11 held selection, revision precedence and racing device selection', async () => {
  const { add, select, race, session, signIn, advance } = await tabs()
  const A = await add(a), B = await add(b), C = await add(a)
  const held = () => select(B, 0)
  const chosen = { activePersonId: A, selectionRevision: 1 }
  expect(await (await select(A, 0)).json()).toEqual(chosen)
  await failure(await held(), 409, 'selection_changed', chosen)
  expect(await (await session()).json()).toMatchObject(chosen)
  for (const revision of [1,2]) {
    expect(await (await select(C, revision)).json()).toEqual({ activePersonId: C, selectionRevision: revision+1 })
  }
  const second = await signIn()
  race(B)
  const winner = { activePersonId: B, selectionRevision: 4 }
  await failure(await select(A, 3), 409, 'selection_changed', winner)
  await failure(await select(id(), 3), 409, 'selection_changed', winner)
  advance()
  expect(await (await session()).json()).toMatchObject(winner)
  expect(await (await session(second)).json()).toMatchObject({ activePersonId: null, selectionRevision: 0 })
})

test('AC19 AC22 revocation while reading the request prevents creating a profile', async () => {
  const { app, db, signIn } = await api()
  const cookie = await signIn()
  // Simulate reset-password completing between the guard and the body reaching the route.
  const body = new ReadableStream({
    pull(controller) {
      db.delete(sessions).run()
      controller.enqueue(new TextEncoder().encode(JSON.stringify(a)))
      controller.close()
    },
  }, { highWaterMark: 0 })
  const options = {
    method: 'POST', body, duplex: 'half', headers: { cookie, 'Content-Type': 'application/json', 'Idempotency-Key': id() },
  }
  await failure(await app.request('/api/people', options), 401, 'unauthenticated')
  expect(db.select().from(people).all()).toEqual([])
})

import { ESLint } from 'eslint'
import { expect, test } from 'vitest'

const eslint = new ESLint()
const domain = 'packages/domain/src/index.ts'
const domainTest = 'packages/domain/test/index.test.ts'
const web = 'apps/web/src/x.ts'
const server = 'apps/server/src/x.ts'
const jsx = web + 'x'

async function lint(filePath: string, code: string) {
  const [result] = await eslint.lintText(code, { filePath })
  expect(result).toBeDefined()
  expect(result!.fatalErrorCount).toBe(0)
  expect(result!.warningCount).toBe(0)
  return result!.messages
}

function rejects(file: string, code: string, ruleId = 'crema/import-boundary', message?: string) {
  test(`${file} rejects ${code}`, async () => {
    const messages = await lint(file, code)
    expect(messages).toContainEqual(expect.objectContaining({
      ruleId, line: 1, severity: 2, ...(message && { message: expect.stringContaining(message) }),
    }))
  })
}

function accepts(file: string, code: string) {
  test(`${file} accepts ${code}`, async () => {
    expect(await lint(file, code)).toEqual([])
  })
}

for (const code of [
  "import fs from 'fs'; export const read = fs.readFileSync",
  "import { readFile } from 'node:fs/promises'; export { readFile }",
  "import 'node:fs'",
  "import '../../../apps/server/src/main'",
  "import { Hono } from 'hono'; export { Hono }",
  "import type { Context } from 'hono'; export type C = Context",
  "import { app } from '../../../apps/server/src/app'; export { app }",
  "export * from '../../../apps/server/src/app'",
  "export type { App } from '../../../apps/server/src/app'",
  "import { a } from '../src2/x'; export { a }",
  "import { h } from '../test/helpers'; export { h }",
  "import { test } from 'vitest'; export { test }",
  "import fs = require('fs'); export { fs }",
  "export type Routes = typeof import('../../../apps/server/src/app').app",
  "export type C = import('hono').Context",
]) rejects(domain, code)

for (const directive of ['types="node"', 'path="../../../apps/server/src/app.ts"', 'lib="dom"']) {
  rejects(domain, `/// <reference ${directive} />\nexport {}`, '@typescript-eslint/triple-slash-reference')
}
for (const file of [domain, domainTest]) {
  rejects(file, "const fs = require('node:fs'); export { fs }", 'no-restricted-syntax', 'No require in domain')
  rejects(file, "await import('./x')", 'no-restricted-syntax', 'No dynamic import in domain')
}
rejects(domain, 'Date.now()', 'no-restricted-properties', 'Pass the current time explicitly')
rejects(domain, 'Math.random()', 'no-restricted-properties', 'No randomness in domain')
rejects(domain, 'new Date()', 'no-restricted-syntax', 'Pass a date explicitly')
for (const code of ['Date()', 'Date(1)']) rejects(domain, code, 'no-restricted-syntax', 'Date() reads the clock')
for (const code of [
  'Temporal.Now.instant()', "fetch('x')", 'Buffer.alloc(1)', 'performance.now()', 'new XMLHttpRequest()',
  'new WebSocket(url)', 'process.env', 'globalThis.x', 'window.x', 'document.title', 'navigator.x',
  'localStorage.x', 'crypto.randomUUID()',
]) rejects(domain, 'export const x = ' + code, 'no-restricted-globals', 'No host globals in domain')

for (const code of [
  "import { b } from '../index'; export { b }", "import '../index'",
  "export type L = typeof import('../index').SUPPORTED_LOCALES",
]) accepts('packages/domain/src/rules/a.ts', code)
for (const code of [
  "import { SUPPORTED_LOCALES } from '../src/index'; export { SUPPORTED_LOCALES }",
  "import { h } from './helpers'; export { h }",
  "import { test } from 'vitest'; export { test }",
  "import fc from 'fast-check'; export { fc }",
]) accepts(domainTest, code)
accepts(domain, 'export const date = new Date(input)')
accepts(domain, 'export const time = Date.UTC(2026, 0, 1)')

for (const markup of [
  '<p>Hello</p>', '<img alt="Coffee" />', "<p>{'Hi'}</p>", '<p>{`Été ${name}`}</p>', '<p>2</p>',
  '<p title={"Nom"} />', '<input placeholder="Dose" />', '<p aria-label="Name" />',
  '<p aria-description="Name" />', '<p aria-placeholder="Name" />',
  '<p aria-roledescription="Name" />', '<p aria-valuetext="Name" />',
]) rejects(jsx, 'export const x = ' + markup, 'crema/jsx-literals', 'Translate user-facing JSX literals')
for (const markup of ["<p>{t('app.tagline')}</p>", '<div className="x" />', '<p>·</p>', '<img alt="" />']) {
  accepts(jsx, 'export const x = ' + markup)
}

for (const file of [web, server]) {
  rejects(file, "import { test } from 'vitest'; export { test }")
  rejects(file, "export const m = await import('../test/helpers')")
}
for (const code of [
  "export const m = await import('vitest')",
  "import fs from 'fs'; export const r = fs.readFileSync",
  "import { h } from '../test/helpers'; export { h }",
  "export const w = new Worker(new URL('../test/worker.ts', import.meta.url), { type: 'module' })",
  "export type T = import('vitest').Test",
  "export const m = await import(`../test/helpers`)",
]) rejects(web, code)
for (const target of ['import(name)', 'require(name)', 'new URL(name, import.meta.url)']) {
  rejects(web, `const name = './a'; export const m = ${target}`, 'crema/import-boundary', 'dynamic import target must be a literal')
}
rejects(web, "export const helpers = import.meta.glob('../test/helpers.ts', { eager: true })",
  'no-restricted-syntax', 'import.meta.glob bypasses')
rejects(server, "export * from '../test/helpers'")
rejects(server, "export const h = require('../test/helpers')")
rejects('apps/web/src/x.test.ts', 'export {}', 'no-restricted-syntax', 'tests live in test/')
rejects('tools/checks/src/x.spec.ts', 'export {}', 'no-restricted-syntax', 'tests live in test/')

accepts(jsx, "import { useTranslation } from 'react-i18next'; export { useTranslation }")
accepts(jsx, "import { lazy } from 'react'; export const Settings = lazy(() => import('./pages/Settings'))")
accepts(jsx, "export const w = new Worker(new URL('./workers/w.ts', import.meta.url), { type: 'module' })")
accepts(web, "import { createRoot } from 'react-dom/client'; export { createRoot }")
accepts(server, "import { Hono } from 'hono'; export { Hono }")
accepts(server, "import fs from 'node:fs'; export const r = fs.readFileSync")
accepts(server, "import fs from 'fs'; export const read = fs.readFileSync")
accepts(server, "export const m = await import('./routes/health')")
accepts('apps/web/test/app.test.tsx', "import { App } from '../src/App'; export { App }")
accepts('apps/web/test/app.test.tsx', "import { test } from 'vitest'; export { test }")

const writer = 'apps/server/src/favourites/promote-favourite.ts'
const outside = 'apps/server/src/shots/x.ts'
for (const [snippet, denied] of [
  ...[
    'db.insert(favourites)', 'tx.update(favourites)', 'db.delete(favourites)', 'tx.update(schema.favourites)',
    'tx.update(fav)', 'const t = favourites; db.delete(t)', "db.prepare('UPDATE favourites SET replaced_at = ?')",
    "db.prepare('update main.favourites set x')", "'insert into \"favourites\" values (?)'",
    "'INSERT OR REPLACE INTO favourites …'", 'tx.run(sql`DELETE FROM favourites WHERE id = ${id}`)',
    'tx.run(sql`UPDATE ${favourites} SET replaced_at = ${now}`)', 'sql`DELETE FROM ${schema.favourites}`',
  ].map(code => [code,true] as const),
  ...[
    'db.select().from(favourites)', 'db.select().from(schema.favourites)', "'SELECT * FROM favourites'",
    'sql`SELECT * FROM ${favourites}`', "'UPDATE favourites_archive SET x'", 'tx.update(coffees)',
    'function other(fav) { tx.update(fav) }',
  ].map(code => [code,false] as const),
]) {
  test('AC13 favourite-write-path ' + snippet, async () => {
    const code = "import { favourites, favourites as fav } from '../persistence/schema'; " +
      "import * as schema from '../persistence/schema'; " + snippet
    for (const file of [outside, writer, 'apps/server/test/x.ts']) {
      const hits = (await lint(file,code)).filter(m => m.ruleId === 'crema/favourite-write-path')
      expect(hits).toHaveLength(denied && file === outside ? 1 : 0)
    }
  })
}

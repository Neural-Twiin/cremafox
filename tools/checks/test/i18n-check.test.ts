import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test } from 'vitest'

function run(fixture: string) {
  const file = join(import.meta.dirname, '../fixtures/i18n', fixture + '.json')
  const { en, fr, allowlist } = JSON.parse(readFileSync(file, 'utf8'))
  const root = mkdtempSync(join(tmpdir(), 'crema-i18n-'))
  try {
    mkdirSync(join(root, 'locales'))
    writeFileSync(join(root, 'locales/en.json'), JSON.stringify(en))
    writeFileSync(join(root, 'locales/fr.json'), JSON.stringify(fr))
    writeFileSync(join(root, 'informal-allowlist.json'), JSON.stringify(allowlist))
    return spawnSync(process.execPath, ['tools/checks/src/i18n-check.ts', root], { encoding: 'utf8' })
  } finally {
    rmSync(root, { recursive: true })
  }
}

test.each([
  ['missing', 'fr cup: missing key'],
  ['extra', 'en cup: missing key (extra in fr)'],
  ['empty', 'fr cup: empty value'],
  ['number', 'fr cup: expected a string'],
  ['invalid', 'fr cup: invalid ICU'],
  ['args', 'fr cup: ICU arguments [total] differ from en [count]'],
  ['informal', 'fr cup: informal "Tu"'],
  ['elision', 'fr cup: informal "t’"'],
  ['plural', 'fr cup: informal "tu"'],
  ['reason', 'fr cup: missing reason'],
  ['stale', 'fr cup: stale allowlist token'],
])('rejects %s', (fixture, diagnostic) => {
  const { status, stderr } = run(fixture)
  expect(stderr).toContain(diagnostic)
  expect(status).toBe(1)
})

test('reports every combined failure', () => {
  const { status, stderr } = run('combined')
  expect(stderr).toContain('fr missing: missing key')
  expect(stderr).toContain('fr cup: informal "Ton"')
  expect(stderr).toContain('en title: empty value')
  expect(status).toBe(1)
})

test('checks remaining forms, including straight apostrophes', () => {
  const { status, stderr } = run('tokens')
  for (const token of ['toi', 'TA', 'tes', "T'"]) {
    expect(stderr).toContain(`fr cup: informal "${token}"`)
  }
  expect(status).toBe(1)
})

test.each(['words', 'arg-name', 'allowed'])('accepts %s', fixture => {
  const { status, stderr } = run(fixture)
  expect(status, stderr).toBe(0)
})

test('AC18 reports the second catalogue directory, locale and missing key', () => {
  const { status, stderr } = spawnSync(process.execPath, ['tools/checks/src/i18n-check.ts',
    'apps/web/src/i18n', 'tools/checks/fixtures/server-i18n'], { encoding: 'utf8' })
  expect(status).toBe(1)
  expect(stderr).toContain('server-i18n fr setup.ready: missing key')
})

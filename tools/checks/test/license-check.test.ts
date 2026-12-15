import { execFileSync, spawnSync } from 'node:child_process'
import { cpSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { expect, test } from 'vitest'
import { checkLicenses } from '../src/license-check.ts'

const dep = { name: 'example', versions: ['1.0.0'] }

test.each(['MIT', '(MIT OR GPL-3.0-only)', 'MIT AND (ISC OR GPL-3.0-only)'])('allows %s', license => {
  expect(checkLicenses({ [license]: [{ ...dep, license }] }, [])).toEqual([])
})

test.each(['(MIT AND GPL-3.0-only)', 'Unknown', undefined])('rejects %s', license => {
  expect(checkLicenses({ group: [{ ...dep, license }] }, [])).toEqual([
    `example@1.0.0: disallowed license ${license ?? 'Unknown'}`,
  ])
})

test('reports all versions and paths, except the exact version with owner approval', () => {
  const report = {
    group: [
      { ...dep, versions: ['1', '2'], license: 'GPL-3.0-only' },
      { name: 'local', versions: [null], paths: ['/fixture'] },
    ],
  }
  const entry = { name: 'example', version: '1' }
  expect(checkLicenses(report, [entry])).toHaveLength(3)
  expect(checkLicenses(report, [{ ...entry, approval: 'CREMA-123 comment 45' }])).toEqual([
    'example@2: disallowed license GPL-3.0-only',
    'local@/fixture: disallowed license Unknown',
  ])
})

test('rejects the offline seeded GPL production dependency', () => {
  const cwd = mkdtempSync(join(tmpdir(), 'crema-gpl-'))
  try {
    cpSync(join(import.meta.dirname, '../fixtures/seeded-gpl'), cwd, { recursive: true })
    execFileSync('pnpm', ['install', '--offline', '--ignore-workspace'], { cwd })
    const { stderr, status } = spawnSync(process.execPath, [resolve('tools/checks/src/license-check.ts')], {
      cwd, encoding: 'utf8',
    })
    expect(stderr).toMatch(/gpl-fixture@.+: disallowed license GPL-3.0-only/)
    expect(status).toBe(1)
  } finally {
    rmSync(cwd, { recursive: true })
  }
})

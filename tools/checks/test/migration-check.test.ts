import { spawnSync } from 'node:child_process'
import { expect, test } from 'vitest'

function check(name: string) {
  return spawnSync(process.execPath, ['tools/checks/src/migration-check.ts',
    'tools/checks/fixtures/migrations/' + name], { encoding: 'utf8' })
}

test('AC7 rejects every forbidden statement, gap, duplicate and bad name', () => {
  const { status, stderr } = check('invalid')
  expect(status).toBe(1)
  'BEGIN COMMIT END ROLLBACK SAVEPOINT RELEASE VACUUM ATTACH DETACH PRAGMA'.split(' ').forEach((word,i) =>
    expect(stderr).toContain(`0001_banned.sql:${i+1}: ${word}`))
  expect(stderr).toContain('0003_gap.sql:1: expected version 2')
  expect(stderr).toContain('0003_repeat.sql:1: duplicate')
  expect(stderr).toContain('Bad.sql:1: expected NNNN_lower_snake.sql')
})

test('AC7 reports all three violations together', () => {
  expect(check('combined').stderr.trim().split('\n')).toEqual([
    '0001_errors.sql:1: PRAGMA', '0001_errors.sql:2: VACUUM', '0001_errors.sql:3: COMMIT',
  ])
})

test('AC7 allows triggers, quoted strings, identifiers and comments', () => {
  const { status, stderr } = check('valid')
  expect(status, stderr).toBe(0)
})

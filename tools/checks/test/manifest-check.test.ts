import { execFileSync } from 'node:child_process'
import { expect, test } from 'vitest'
import { checkManifests } from '../src/manifest-check.ts'

const pkg = { name: '@crema/app', license: 'Apache-2.0' }

test('reports missing and incorrect licenses including the root', () => {
  expect(checkManifests([{ name: 'root' }, { name: 'other' }, { ...pkg, license: 'MIT' }])).toEqual([
    'root: expected license Apache-2.0, found missing',
    'other: expected license Apache-2.0, found missing',
    '@crema/app: expected license Apache-2.0, found MIT',
  ])
})

test.each(['link:../x', 'file:../x', 'portal:x', 'git+ssh://x', 'github:user/x', 'https://x', 'latest'])(
  'rejects production specifier %s', spec => {
    for (const field of ['dependencies', 'optionalDependencies']) {
      expect(checkManifests([{ ...pkg, [field]: { example: spec } }])).toEqual([
        `@crema/app: example must use semver or workspace:, found ${spec}`,
      ])
    }
  },
)

test('permits semver, workspace and development links', () => {
  const valid = {
    ...pkg, dependencies: { local: 'workspace:*', example: '^1.2.3' }, devDependencies: { x: 'link:../x' },
  }
  expect(checkManifests([valid])).toEqual([])
})

test('checks the workspace through pnpm, excluding fixtures', () => {
  execFileSync(process.execPath, ['tools/checks/src/manifest-check.ts'])
})

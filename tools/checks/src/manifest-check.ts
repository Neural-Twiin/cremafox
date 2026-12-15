import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { validRange } from 'semver'

interface Manifest {
  name: string
  license?: string
  dependencies?: Record<string, string>
  optionalDependencies?: Record<string, string>
}

export function checkManifests(manifests: Manifest[]) {
  const errors: string[] = []
  for (const manifest of manifests) {
    if (manifest.license !== 'Apache-2.0') {
      errors.push(`${manifest.name}: expected license Apache-2.0, found ${manifest.license ?? 'missing'}`)
    }
    for (const deps of [manifest.dependencies, manifest.optionalDependencies]) {
      for (const [name, specifier] of Object.entries(deps ?? {})) {
        if (!specifier.startsWith('workspace:') && !(specifier.trim() && validRange(specifier))) {
          errors.push(`${manifest.name}: ${name} must use semver or workspace:, found ${specifier}`)
        }
      }
    }
  }
  return errors
}

if (import.meta.main) {
  const projects: { path: string }[] = JSON.parse(execFileSync(
    'pnpm', ['-r', 'list', '--depth', '-1', '--json'], { encoding: 'utf8' },
  ))
  const manifests = projects.map(({ path }) => JSON.parse(readFileSync(join(path, 'package.json'), 'utf8')))
  const errors = checkManifests(manifests)
  for (const error of errors) console.error(error)
  if (errors.length) process.exitCode = 1
}

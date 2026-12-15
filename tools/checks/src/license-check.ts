import { execFileSync } from 'node:child_process'
import parse from 'spdx-expression-parse'
import allowlist from '../license-allowlist.json' with { type: 'json' }
import exceptions from '../license-exceptions.json' with { type: 'json' }

interface Dependency {
  name: string
  versions: (string | null)[]
  paths?: string[]
  license?: string
}

interface Exception {
  name: string
  version: string
  approval?: string
}

function allowed(node: parse.Info): boolean {
  if ('license' in node) return !node.exception && !node.plus && allowlist.includes(node.license)
  return node.conjunction === 'or'
    ? allowed(node.left) || allowed(node.right)
    : allowed(node.left) && allowed(node.right)
}

function allowedExpression(license: string) {
  try {
    return allowed(parse(license))
  } catch {
    return false // Unparseable expressions are reported alongside disallowed licences.
  }
}

export function checkLicenses(report: Record<string, Dependency[]>, approvals: Exception[]) {
  const errors: string[] = []
  for (const dep of Object.values(report).flat()) {
    const license = dep.license?.trim() || 'Unknown'
    if (allowedExpression(license)) continue
    const versions = dep.versions.length ? dep.versions : [null]
    for (const [i, version] of versions.entries()) {
      if (version && approvals.some(entry => entry.name === dep.name && entry.version === version
          && /\bCREMA-\d+\b/.test(entry.approval ?? ''))) continue
      errors.push(`${dep.name}@${version ?? dep.paths?.[i] ?? 'unknown path'}: disallowed license ${license}`)
    }
  }
  return errors
}

if (import.meta.main) {
  const report = JSON.parse(execFileSync('pnpm', ['licenses', 'list', '--prod', '--json'], {
    encoding: 'utf8', maxBuffer: 16 * 1024 * 1024,
  }))
  const errors = checkLicenses(report, exceptions)
  for (const error of errors) console.error(error)
  if (errors.length) process.exitCode = 1
}

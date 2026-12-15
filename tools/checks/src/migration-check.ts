import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const banned = new Set(['BEGIN','COMMIT','END','ROLLBACK','SAVEPOINT','RELEASE','VACUUM','ATTACH','DETACH','PRAGMA'])
// Keep quoted tokens opaque. Inside a trigger only a statement-initial END
// closes the body (a CASE ... END expression does not).
const tokens = /--[^\n]*|\/\*[\s\S]*?(?:\*\/|$)|'(?:''|[^'])*'|"(?:""|[^"])*"|`(?:``|[^`])*`|\[[^\]]*\]|[\w$]+|[^\s]/g
function checkSql(file: string, sql: string) {
  let prefix: string[] = []
  let trigger = false
  let body = false
  for (const match of sql.matchAll(tokens)) {
    const word = match[0].toUpperCase()
    if (word.startsWith('--') || word.startsWith('/*')) continue
    if (word === ';') {
      prefix = []
      if (!body) trigger = false
      continue
    }
    if (body && !prefix.length && word === 'END') body = false
    else if (!body && !prefix.length && banned.has(word)) {
      problem(file, sql.slice(0, match.index).split('\n').length, word)
    }
    if (prefix.length < 3) prefix.push(word)
    if (/^CREATE (TEMP(ORARY)? )?TRIGGER$/.test(prefix.join(' '))) trigger = true
    if (trigger && word === 'BEGIN') body = true
  }
}

function problem(file: string, line: number, text: string) {
  console.error(`${file}:${line}: ${text}`)
  process.exitCode = 1
}

const dir = process.argv[2] ?? 'apps/server/migrations'
let previous = 0
for (const entry of readdirSync(dir, { withFileTypes: true }).sort((a,b) => a.name < b.name ? -1 : 1)) {
  const file = entry.name
  if (!entry.isFile() || !/^\d{4}_[a-z][a-z0-9]*(_[a-z0-9]+)*\.sql$/.test(file)) {
    problem(file, 1, 'expected NNNN_lower_snake.sql')
  }
  if (/^\d{4}_/.test(file)) {
    const version = Number(file.slice(0,4))
    if (version !== previous + 1) problem(file, 1, version === previous && previous ? 'duplicate' : `expected version ${previous + 1}`)
    previous = version
  }
  if (entry.isFile()) checkSql(file, readFileSync(join(dir, file), 'utf8'))
}
if (!previous) problem(dir, 1, 'missing version 1')

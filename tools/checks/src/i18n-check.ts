import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { parse, TYPE, type MessageFormatElement } from '@formatjs/icu-messageformat-parser'

const dirs = process.argv.slice(2)
for (const dir of dirs.length ? dirs : ['apps/web/src/i18n', 'apps/server/src/i18n']) {
  console.log(dir)
  checkDirectory(resolve(dir))
}

function checkDirectory(root: string) {
  const read = (file: string) => JSON.parse(readFileSync(resolve(root, file), 'utf8'))
  type Entry = { key: string; token: string; reason?: string }
  const allowlist: Entry[] = read('informal-allowlist.json')
  const used = new Set<Entry>()
  const errors: string[] = []
  const informal = /(?<![\p{L}\p{M}\p{N}_])(?:(?:tu|toi|ton|ta|tes)(?![\p{L}\p{M}\p{N}_])|t['’])/giu

  function checkFrench(key: string, text: string) {
    for (const [token] of text.matchAll(informal)) {
      const entry = allowlist.find(e => e.key === key && e.token.toLowerCase() === token.toLowerCase())
      if (entry) used.add(entry)
      else errors.push(`fr ${key}: informal "${token}"`)
    }
  }

  function checkLocale(locale: string) {
    const keys = new Map<string, string[]>()

    function walk(key: string, value: unknown) {
      if (value && typeof value === 'object' && !Array.isArray(value) && Object.keys(value).length) {
        for (const [part, child] of Object.entries(value)) {
          walk(key ? `${key}.${part}` : part, child)
        }
        return
      }

      const args = new Set<string>()
      function visit(elements: MessageFormatElement[]) {
        for (const element of elements) {
          if (element.type === TYPE.literal) {
            if (locale === 'fr') checkFrench(key, element.value)
          } else if (element.type !== TYPE.pound) {
            args.add(element.value)
            if (element.type === TYPE.tag) visit(element.children)
            if (element.type === TYPE.select || element.type === TYPE.plural) {
              for (const option of Object.values(element.options)) visit(option.value)
            }
          }
        }
      }

      if (typeof value !== 'string') errors.push(`${locale} ${key}: expected a string`)
      else if (!value.trim()) errors.push(`${locale} ${key}: empty value`)
      else {
        try {
          visit(parse(value))
        } catch (error) {
          errors.push(`${locale} ${key}: invalid ICU (${error})`)
        }
      }
      if (keys.has(key)) errors.push(`${locale} ${key}: duplicate key`)
      keys.set(key, [...args].sort())
    }

    walk('', read(`locales/${locale}.json`))
    return keys
  }

  const en = checkLocale('en')
  const fr = checkLocale('fr')
  for (const key of new Set([...en.keys(), ...fr.keys()])) {
    if (!en.has(key)) errors.push(`en ${key}: missing key (extra in fr)`)
    else if (!fr.has(key)) errors.push(`fr ${key}: missing key`)
    else if (JSON.stringify(en.get(key)) !== JSON.stringify(fr.get(key))) {
      errors.push(`fr ${key}: ICU arguments [${fr.get(key)}] differ from en [${en.get(key)}]`)
    }
  }
  for (const entry of allowlist) {
    if (!entry.reason?.trim()) errors.push(`fr ${entry.key}: missing reason for "${entry.token}"`)
    if (!used.has(entry)) errors.push(`fr ${entry.key}: stale allowlist token "${entry.token}"`)
  }
  for (const error of errors) console.error(root, error)
  if (errors.length) process.exitCode = 1
}

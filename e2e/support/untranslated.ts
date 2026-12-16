import { expect, test, type Page } from '@playwright/test'
import { copy, other } from '../fixtures'

function messages(tree: object, prefix = ''): [string, string][] {
  return Object.entries(tree).flatMap(([key, value]): [string, string][] =>
    typeof value === 'string' ? [[prefix + key, value]] : messages(value, prefix + key + '.'))
}

export async function checkLanguage(page: Page, locale = test.info().project.name) {
  await expect(page.locator('html')).toHaveAttribute('lang', locale)
  const current = messages(copy(locale))
  const allowed = new Set(current.map(([, text]) => text))
  const forbidden = new Set(current.map(([key]) => key))
  // shortcut: rendered ICU arguments vary, add per-message assertions for dynamic copy as flows expand
  for (const [key, text] of messages(copy(other(locale)))) {
    forbidden.add(key)
    if (!text.includes('{') && !allowed.has(text)) forbidden.add(text)
  }
  const visible = await page.locator('body :visible').allInnerTexts()
  const matches = visible.flatMap(text => [text, ...text.split('\n')])
    .map(text => text.trim()).filter(text => forbidden.has(text))
  expect([...new Set(matches)], page.url()).toEqual([])
}

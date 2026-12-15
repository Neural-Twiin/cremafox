import { FIELD_RULES, validateBag, validateCoffee, validateGrinder, type ValidationIssue } from '@crema/domain'
import type { TFunction } from 'i18next'
import { formatIssue } from '../i18n/format-issue'
import { expected, kindOf, type Item, type Kind, type Summary } from '../api/equipment'
import { editDiff, type Draft } from './edit-diff'

export const fields = {
  grinders: ['name', 'finerIs', 'stepSize', 'minSetting', 'maxSetting'],
  coffees: ['roaster', 'name', 'origin', 'process', 'roastLevel'],
  bags: ['coffeeId', 'roastDate', 'openedDate'],
}

export function label(kind: Kind, field: string) {
  if (field === 'coffeeId') return 'coffee.label'
  const grinder: Draft = { finerIs: 'finerLegend', stepSize: 'step', minSetting: 'min', maxSetting: 'max' }
  return kind.slice(0, -1) + '.' + (grinder[field] ?? field)
}

export function draftFor(kind: Kind, locale: string, row?: Item): Draft {
  const values: Record<string, unknown> = row ?? { stepSize: FIELD_RULES.stepSize.default }
  return Object.fromEntries(fields[kind].map(field => {
    const value = values[field]
    return [field, typeof value === 'number' ? value.toLocaleString(locale, { useGrouping: false }) : String(value ?? '')]
  }))
}

export function message(t: TFunction, issue: ValidationIssue) {
  return issue.field === 'finerIs' && issue.code === 'required'
    ? t('grinder.finerRequired') : formatIssue(t, issue)
}

// validateGrinder uses parseDecimal for each setting, including comma decimals.
export const validate = { grinders: validateGrinder, coffees: validateCoffee, bags: validateBag }

export function editModel(row: Item, loaded: Draft, draft: Draft, target?: Summary) {
  const kind = kindOf(row)
  const edits = editDiff(loaded, draft, fields[kind])
  if (!edits.length) return { type: 'noChanges' } as const
  const result = validate[kind](draft)
  if (!result.ok) return { type: 'invalid', issues: result.issues } as const
  const values: Record<string, unknown> = result.value
  const changes = Object.fromEntries(edits.map(({ field }) => [field, values[field]]))
  if ('coffeeId' in changes) {
    if (!target || target.id !== draft.coffeeId) return { type: 'missingCoffee' } as const
    Object.assign(changes, expected(target))
  }
  return { type: 'save', changes } as const
}

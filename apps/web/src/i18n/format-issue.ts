import { messageFor, type ValidationIssue } from '@crema/domain'
import type { TFunction } from 'i18next'

export function formatIssue(t: TFunction, issue: ValidationIssue) {
  const { key, params, fieldLabelKey } = messageFor(issue)
  return t(key, { ...params, field: t(fieldLabelKey) })
}

import { expect, test } from 'vitest'
import { FIELD_RULES, ISSUE_CATALOGUE } from '@crema/domain'
import { initI18n } from '../src/i18n'
import { formatIssue } from '../src/i18n/format-issue'
import { draftFor, message, validate } from '../src/equipment/form-models'

test.each(['en','fr'] as const)('AC11 %s domain validation and direction override', async locale => {
  const t = await initI18n(locale)
  expect(draftFor('grinders', locale).stepSize).toBe(FIELD_RULES.stepSize.default.toLocaleString(locale))
  expect(validate.grinders({ name: 'A', finerIs: 'higher', stepSize: '0,5' })).toMatchObject({ value: { stepSize: 0.5 } })
  expect(validate.coffees({ name: ' ', roaster: 'A' }).ok).toBe(false)
  expect(validate.bags({ roastDate: '2026-02-30' }).ok).toBe(false)
  for (const issue of ISSUE_CATALOGUE) {
    const override = issue.field === 'finerIs' && issue.code === 'required'
    expect(message(t, issue)).toBe(override ? t('grinder.finerRequired') : formatIssue(t, issue))
  }
  expect(message(t, { field: 'finerIs', code: 'required' })).toBe(t('grinder.finerRequired'))
})

import { FIELD_RULES, type NumericField } from './fields'
import type { TextField, ValidationIssue } from './validation'

const labels = {
  displayName: 'person.name', language: 'person.language', targetRatio: 'person.ratio',
  targetTimeMinS: 'person.timeFrom', targetTimeMaxS: 'person.timeTo',
  finerIs: 'grinder.finerLegend', stepSize: 'grinder.step', minSetting: 'grinder.min', maxSetting: 'grinder.max',
  roaster: 'coffee.roaster', origin: 'coffee.origin', process: 'coffee.process', roastLevel: 'coffee.roastLevel',
  roastDate: 'bag.roastDate', openedDate: 'bag.openedDate', grind: 'shot.grind', doseG: 'shot.dose',
  yieldG: 'shot.yield', timeS: 'shot.time', note: 'shot.note',
  taste: 'rate.taste', strength: 'rate.strength', overall: 'rate.overall',
}

const ranges: Record<NumericField, [key: string, example: number]> = {
  targetRatio: ['valid.ratio', 2], targetTimeMinS: ['valid.timeMin', 25], targetTimeMaxS: ['valid.timeMax', 30],
  stepSize: ['valid.step', 0.5], minSetting: ['valid.bound', 0], maxSetting: ['valid.bound', 40],
  grind: ['valid.grindMin', 12], doseG: ['valid.dose', 18.5], yieldG: ['valid.yield', 36], timeS: ['valid.time', 27],
  taste: ['valid.score', 0], strength: ['valid.score', 0], overall: ['valid.score', 4],
}

export function messageFor(issue: ValidationIssue) {
  const fieldLabelKey = issue.field === 'name' ? `${issue.owner}.name` : labels[issue.field]
  const message = (key: string, params: Record<string, number> = {}) => ({ key, params, fieldLabelKey })
  switch (issue.code) {
    case 'required': return message('valid.required')
    case 'invalid_choice': return message('valid.choice')
    case 'invalid_date': return message('valid.date')
    case 'invalid_text': return message('valid.text')
    case 'invalid_number': return message('valid.number', { example: ranges[issue.field][1] })
    case 'min_not_below_max': return message('valid.minBelowMax')
    case 'too_long':
      return message(issue.field === 'note' ? 'valid.note' : 'valid.length', { max: FIELD_RULES[issue.field].max })
    case 'too_many_decimals': {
      const max = FIELD_RULES[issue.field].maxDecimals
      return max === 0 ? message('valid.integer') : message('valid.decimals', { max })
    }
    case 'out_of_range': {
      const rule = FIELD_RULES[issue.field]
      const min = 'minExclusive' in rule ? rule.minExclusive : rule.min
      return message(ranges[issue.field][0], { min, max: rule.max })
    }
    case 'grind_out_of_range': {
      const { min, max } = issue
      if (min === null) return message('valid.grinderMax', { max: max! })
      if (max === null) return message('valid.grinderMin', { min })
      return message('valid.grinderRange', { min, max })
    }
  }
}

const numericFields = Object.keys(ranges) as NumericField[]
const textFields: Exclude<TextField, 'name'>[] = ['displayName', 'roaster', 'origin', 'process', 'roastLevel', 'note']
export const ISSUE_CATALOGUE: readonly ValidationIssue[] = [
  ...numericFields.flatMap(field =>
    (['required', 'invalid_number', 'too_many_decimals', 'out_of_range'] as const).map(code => ({ field, code }))),
  ...(['required', 'too_long', 'invalid_text'] as const).flatMap(code => [
    ...textFields.map(field => ({ field, code })),
    ...(['household', 'coffee', 'grinder'] as const).map(owner => ({ field: 'name' as const, owner, code })),
  ]),
  ...(['language', 'finerIs'] as const).flatMap(field =>
    (['required', 'invalid_choice'] as const).map(code => ({ field, code }))),
  { field: 'roastDate', code: 'invalid_date' },
  { field: 'openedDate', code: 'invalid_date' },
  { field: 'maxSetting', code: 'min_not_below_max' },
  { field: 'grind', code: 'grind_out_of_range', min: 1, max: null },
  { field: 'grind', code: 'grind_out_of_range', min: null, max: 10 },
  { field: 'grind', code: 'grind_out_of_range', min: 1, max: 10 },
]

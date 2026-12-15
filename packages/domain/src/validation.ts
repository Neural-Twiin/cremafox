import type { Bounds, Equipment } from './entities'
import { FIELD_RULES, type NumericField } from './fields'
import { parseDecimal, type DecimalError } from './numbers'

export type TextField = 'name' | 'displayName' | 'roaster' | 'origin' | 'process' | 'roastLevel' | 'note'
type NameOwner = 'household' | 'coffee' | 'grinder'
type TextCode = 'required' | 'too_long' | 'invalid_text'
type TextInput = { field: 'name', owner: NameOwner } | { field: Exclude<TextField, 'name'> }
type DateField = 'roastDate' | 'openedDate'
type Choice = 'language' | 'finerIs'
export type ValidationIssue =
  | { field: NumericField, code: DecimalError | 'out_of_range' }
  | (TextInput & { code: TextCode })
  | { field: Choice, code: 'required' | 'invalid_choice' }
  | { field: DateField, code: 'invalid_date' }
  | { field: 'maxSetting', code: 'min_not_below_max' }
  | { field: 'grind', code: 'grind_out_of_range', min: number | null, max: number | null }

export type ValidationResult<T> = { ok: true, value: T } | { ok: false, issues: ValidationIssue[] }
type Input<K extends string> = Partial<Record<K, unknown>>

const blank = (raw: unknown) => raw == null || (typeof raw === 'string' && !raw.trim())

// One collector per call. A partial value never escapes a failed validation.
class Fields {
  private issues: ValidationIssue[] = []

  result<T>(value: T): ValidationResult<T> {
    return this.issues.length ? { ok: false, issues: this.issues } : { ok: true, value }
  }

  text(input: TextInput, raw: unknown) {
    const value = typeof raw === 'string' ? raw.trim() : ''
    const code = blank(raw) ? 'required' : typeof raw !== 'string' ? 'invalid_text'
      : [...value].length > FIELD_RULES[input.field].max ? 'too_long' : null
    if (code) this.issues.push({ ...input, code })
    return value
  }

  optionalText(field: Exclude<TextField, 'name'>, raw: unknown) {
    return blank(raw) ? null : this.text({ field }, raw)
  }

  date(field: DateField, raw: unknown) {
    if (blank(raw)) return null
    const value = typeof raw === 'string' ? raw.trim() : ''
    const date = new Date(value + 'T00:00:00Z')
    if (!/^\d{4}-\d\d-\d\d$/.test(value) || value.startsWith('0000') ||
        !Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== value) {
      this.issues.push({ field, code: 'invalid_date' })
    }
    return value
  }

  choice<K extends Choice>(field: K, raw: unknown): typeof FIELD_RULES[K][number] {
    const value = typeof raw === 'string' ? raw.trim() : ''
    if (!(FIELD_RULES[field] as readonly string[]).includes(value)) {
      this.issues.push({ field, code: blank(raw) ? 'required' : 'invalid_choice' })
    }
    return value as typeof FIELD_RULES[K][number]
  }

  number(field: NumericField, raw: unknown, minimum?: number) {
    const rule = FIELD_RULES[field]
    const result = parseDecimal(raw, rule)
    if (!result.ok) {
      this.issues.push({ field, code: result.code })
      return NaN
    }
    const value = result.value
    const below = 'minExclusive' in rule ? value <= rule.minExclusive : value < (minimum ?? rule.min)
    if (below || value > rule.max) {
      this.issues.push({ field, code: 'out_of_range' })
      return NaN
    }
    return value
  }

  targets(input: TargetsInput) {
    const targetRatio = this.number('targetRatio', input.targetRatio)
    const targetTimeMinS = this.number('targetTimeMinS', input.targetTimeMinS)
    const min = Number.isFinite(targetTimeMinS) ? targetTimeMinS + 1 : undefined
    const targetTimeMaxS = this.number('targetTimeMaxS', input.targetTimeMaxS, min)
    return { targetRatio, targetTimeMinS, targetTimeMaxS }
  }

  bounds(input: Input<keyof Bounds>) {
    const minSetting = blank(input.minSetting) ? null : this.number('minSetting', input.minSetting)
    const maxSetting = blank(input.maxSetting) ? null : this.number('maxSetting', input.maxSetting)
    if (minSetting !== null && maxSetting !== null && minSetting >= maxSetting) {
      this.issues.push({ field: 'maxSetting', code: 'min_not_below_max' })
    }
    return { minSetting, maxSetting }
  }

  settings(input: SettingsInput) {
    return {
      stepSize: this.number('stepSize', input.stepSize),
      finerIs: this.choice('finerIs', input.finerIs),
      ...this.bounds(input),
    }
  }

  core(input: CoreInput, grinder?: Bounds) {
    const grind = this.number('grind', input.grind)
    if (grinder && outsideBounds(grind, grinder)) {
      this.issues.push({ field: 'grind', code: 'grind_out_of_range',
        min: grinder.minSetting, max: grinder.maxSetting })
    }
    return { grind, doseG: this.number('doseG', input.doseG), yieldG: this.number('yieldG', input.yieldG) }
  }
}

export function validateHousehold(input: Input<'name'>) {
  const fields = new Fields()
  return fields.result({ name: fields.text({ field: 'name', owner: 'household' }, input.name) })
}

type TargetsInput = Input<'targetRatio' | 'targetTimeMinS' | 'targetTimeMaxS'>
export function validatePerson(input: TargetsInput & Input<'displayName' | 'language'>) {
  const fields = new Fields()
  return fields.result({
    displayName: fields.text({ field: 'displayName' }, input.displayName),
    language: fields.choice('language', input.language),
    ...fields.targets(input),
  })
}

export function checkTargets(input: TargetsInput) {
  const fields = new Fields()
  return fields.result(fields.targets(input))
}

type SettingsInput = Input<'stepSize' | 'finerIs' | keyof Bounds>
export function validateGrinder(input: SettingsInput & Input<'name'>) {
  const fields = new Fields()
  return fields.result({ name: fields.text({ field: 'name', owner: 'grinder' }, input.name), ...fields.settings(input) })
}

export function checkBounds(input: Bounds) {
  const fields = new Fields()
  return fields.result(fields.bounds(input))
}

export function checkSettings(input: SettingsInput) {
  const fields = new Fields()
  return fields.result(fields.settings(input))
}

export function validateCoffee(input: Input<'roaster' | 'name' | 'origin' | 'process' | 'roastLevel'>) {
  const fields = new Fields()
  return fields.result({
    roaster: fields.text({ field: 'roaster' }, input.roaster),
    name: fields.text({ field: 'name', owner: 'coffee' }, input.name),
    origin: fields.optionalText('origin', input.origin),
    process: fields.optionalText('process', input.process),
    roastLevel: fields.optionalText('roastLevel', input.roastLevel),
  })
}

export function validateBag(input: Input<DateField>) {
  const fields = new Fields()
  return fields.result({
    roastDate: fields.date('roastDate', input.roastDate),
    openedDate: fields.date('openedDate', input.openedDate),
  })
}

export function outsideBounds(grind: number, { minSetting, maxSetting }: Bounds) {
  return (minSetting != null && grind < minSetting) || (maxSetting != null && grind > maxSetting)
}

type CoreInput = Input<'grind' | 'doseG' | 'yieldG'>
type ShotInput = CoreInput & Input<'timeS'>
export function checkRecipeCore(input: CoreInput) {
  const fields = new Fields()
  return fields.result(fields.core(input))
}

export function checkStoredShot(input: ShotInput) {
  const fields = new Fields()
  return fields.result({ ...fields.core(input), timeS: fields.number('timeS', input.timeS) })
}

export function validateShotRecipe(input: ShotInput & Input<'note'>, grinder: Bounds) {
  const fields = new Fields()
  return fields.result({
    ...fields.core(input, grinder),
    timeS: fields.number('timeS', input.timeS),
    note: fields.optionalText('note', input.note),
  })
}

export function validateRating(input: Input<'taste' | 'strength' | 'overall'>) {
  const fields = new Fields()
  return fields.result({
    taste: fields.number('taste', input.taste),
    strength: fields.number('strength', input.strength),
    overall: fields.number('overall', input.overall),
  })
}

export function checkNewShotEquipment({ grinder, bag, coffee }: Equipment) {
  if (grinder.archivedAt !== null) return { code: 'archived_equipment', which: 'grinder' } as const
  if (bag.archivedAt !== null || coffee.archivedAt !== null) {
    return { code: 'archived_equipment', which: 'bag' } as const
  }
  return null
}

import type { ValidationResult } from './validation'

export class DomainInvariantError extends Error {
  override name = 'DomainInvariantError'
}

// Form validators accept text, but storage must already contain normalised values.
export function assertStored<T extends object>(input: T, result: ValidationResult<T>) {
  if (!result.ok) {
    throw new DomainInvariantError(result.issues.map(i => `${i.field}: ${i.code}`).join(', '))
  }
  for (const field of Object.keys(result.value) as (keyof T & string)[]) {
    if (input[field] !== result.value[field]) throw new DomainInvariantError(`Invalid stored ${field}`)
  }
}

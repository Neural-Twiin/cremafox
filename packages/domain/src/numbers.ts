export type DecimalError = 'required' | 'invalid_number' | 'too_many_decimals'

export function hasAtMostDecimals(value: number, maxDecimals: number) {
  return Number.isFinite(value) && Number(value.toFixed(maxDecimals)) === value
}

export function parseDecimal(input: unknown, { maxDecimals }: { maxDecimals: number }):
  { ok: true, value: number } | { ok: false, code: DecimalError } {
  if (input == null) return { ok: false, code: 'required' }
  let value: number
  if (typeof input === 'string') {
    const text = input.trim().replace(',', '.')
    if (!text) return { ok: false, code: 'required' }
    if (!/^-?(?:\d+(?:\.\d*)?|\.\d+)$/.test(text)) return { ok: false, code: 'invalid_number' }
    if ((text.split('.')[1]?.length ?? 0) > maxDecimals) return { ok: false, code: 'too_many_decimals' }
    value = Number(text)
  } else if (typeof input === 'number') {
    value = input
  } else {
    return { ok: false, code: 'invalid_number' }
  }
  if (!Number.isFinite(value)) return { ok: false, code: 'invalid_number' }
  if (!hasAtMostDecimals(value, maxDecimals)) return { ok: false, code: 'too_many_decimals' }
  return { ok: true, value: value === 0 ? 0 : value }
}

export const toHundredths = (value: number) => Math.round(value * 100)
export const fromHundredths = (value: number) => value / 100
export const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(value, max))

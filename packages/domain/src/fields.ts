export const SUPPORTED_LOCALES = ['en', 'fr'] as const
export type Locale = (typeof SUPPORTED_LOCALES)[number]

const setting = { min: 0, max: 1000, maxDecimals: 2 } as const
const shortText = { max: 60 } as const
export const FIELD_RULES = {
  name: shortText,
  displayName: { max: 40 },
  language: SUPPORTED_LOCALES,
  targetRatio: { min: 1, max: 4, maxDecimals: 1, default: 2 },
  targetTimeMinS: { min: 10, max: 60, maxDecimals: 0, default: 25 },
  targetTimeMaxS: { min: 11, max: 90, maxDecimals: 0, default: 30 },
  stepSize: { minExclusive: 0, max: setting.max, maxDecimals: 2, default: 1 },
  finerIs: ['lower', 'higher'],
  minSetting: setting,
  maxSetting: setting,
  roaster: shortText,
  origin: shortText,
  process: shortText,
  roastLevel: shortText,
  grind: setting,
  doseG: { min: 5, max: 30, maxDecimals: 1 },
  yieldG: { min: 5, max: 120, maxDecimals: 1 },
  timeS: { min: 5, max: 120, maxDecimals: 1 },
  note: { max: 500 },
  taste: { min: -2, max: 2, maxDecimals: 0 },
  strength: { min: -1, max: 1, maxDecimals: 0 },
  overall: { min: 1, max: 5, maxDecimals: 0 },
} as const

export type NumericField = {
  [K in keyof typeof FIELD_RULES]: typeof FIELD_RULES[K] extends { maxDecimals: number } ? K : never
}[keyof typeof FIELD_RULES]

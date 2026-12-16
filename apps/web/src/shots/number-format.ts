import { grindFractionDigits, type Locale } from '@crema/domain'
import type { Detail } from './api'

export function decimal(locale: Locale,value: number | null,step?: number) {
  const { min,max } = step === undefined ? { min: 0,max: 2 } : grindFractionDigits(step)
  return value === null ? '' : new Intl.NumberFormat(locale,{
    minimumFractionDigits: min,maximumFractionDigits: max,useGrouping: false,
  }).format(value)
}

export function summary(locale: Locale,shot: Pick<Detail,'doseG' | 'yieldG' | 'timeS'>) {
  return { dose: decimal(locale,shot.doseG),yield: decimal(locale,shot.yieldG),time: decimal(locale,shot.timeS) }
}

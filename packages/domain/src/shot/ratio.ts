import { fromHundredths, toHundredths } from '../numbers'

export function yieldRatio(doseG: number, yieldG: number) {
  const dose = toHundredths(doseG)
  return fromHundredths(Math.floor((200 * toHundredths(yieldG) + dose) / (2 * dose)))
}

type Change = { from: number, to: number }
export function adjustmentDelta({ from, to }: Change) {
  return fromHundredths(Math.abs(toHundredths(to) - toHundredths(from)))
}

export const ratioDirection = ({ from, to }: Change) => to < from ? 'high' : 'low'

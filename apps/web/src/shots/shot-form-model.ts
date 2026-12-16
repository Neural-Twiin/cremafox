import { defaultGrinderId, FIELD_RULES, parseDecimal, stepGrind, validateShotRecipe, type Locale } from '@crema/domain'
import type { GrinderRow } from '../api/equipment'
import { newCreationKey } from '../session/creation-key'
import type { Bag, NextShot } from './api'
import { decimal } from './number-format'
import { prefillView } from './prefill-view'

type Grind = { text: string, basis?: GrinderRow['finerIs'] }
export type Draft = {
  options: GrinderRow[], id: string, previous?: { value: string, grinder: string },
  grinds: Record<string,Grind>, doseG: string, yieldG: string, timeS: string, note: string,
}
export function initial(data: NextShot, locale: Locale): Draft {
  const { options,grinderId: id,text } = prefillView(data,locale)
  const { grind,...fields } = text
  const basis = data.changed?.variable === 'grind' ? options.find(g => g.id === id)?.finerIs : undefined
  return { ...fields,options,id,grinds: { [id]: { text: grind,basis } } }
}
export const selected = (d: Draft) => d.options.find(g => g.id === d.id)
export const grind = (d: Draft): Grind => d.grinds[d.id] ?? { text: '' }
export const directionChanged = (d: Draft) => !!grind(d).basis && grind(d).basis !== selected(d)?.finerIs

export function setGrind(d: Draft,text: string,basis?: GrinderRow['finerIs']): Draft {
  return { ...d,grinds: { ...d.grinds,[d.id]: { text,basis } } }
}

export function choose(d: Draft,id: string): Draft {
  if (id === d.id) return d
  const grinds = { ...d.grinds }
  const value = grind(d).text
  const previous = d.id && value ? { value,grinder: selected(d)!.name } : d.previous
  if (!d.id && value) grinds[id] = { text: value }
  delete grinds['']
  return { ...d,id,grinds,previous: grinds[id]?.text ? undefined : previous }
}

export function refresh(d: Draft,options: GrinderRow[],prefer = d.id): Draft {
  const id = !d.options.length ? defaultGrinderId(options.map(g => g.id),prefer)
    : options.find(g => g.id === prefer)?.id
  return { ...choose(d,id ?? ''),options }
}

export function step(d: Draft,dir: 'finer' | 'coarser',locale: Locale) {
  const g = selected(d)
  const parsed = parseDecimal(grind(d).text,FIELD_RULES.grind)
  if (!g || !parsed.ok) return null
  const next = stepGrind(parsed.value,g,dir)
  return next === null ? null : setGrind(d,decimal(locale,next,g.stepSize),g.finerIs)
}

export function validate(d: Draft,bag: Bag) {
  const grinder = selected(d)
  if (!grinder) return { issues: [{ field: 'grinderId',code: 'required' }] } as const
  const result = validateShotRecipe({ ...d,grind: grind(d).text },grinder)
  if (!result.ok) return { issues: result.issues }
  const appliedFinerIs = grind(d).basis
  return { body: { ...result.value,bagId: bag.id,bagVersion: bag.version,grinderId: d.id,
    ...(appliedFinerIs ? { appliedFinerIs } : {}) } }
}

// shortcut: shot create key is per form instance; a reload after an uncertain save can duplicate a shot, persist the key if that shows up in use
export const submission = (body: object) => ({ key: newCreationKey(),body: structuredClone(body) })

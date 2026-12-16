import { expect,test } from 'vitest'
import { parseDecimal } from '@crema/domain'
import { initI18n } from '../src/i18n/index'
import { prefillView } from '../src/shots/prefill-view'
import { data,mill,adjust,keep,favourite } from './shot-fixture'

for (const locale of ['en','fr'] as const) test('AC29 A B U E C R N round-trip values and honest banners '+locale,async () => {
  const t = await initI18n(locale)
  for (const [stepSize,grind,expected] of [[1,12.25,'12.25'],[0.5,12,'12.0'],[1,1000,'1000']] as const) {
    const view = prefillView({ ...data,recipe: { ...data.recipe,grind },activeGrinders: [{ ...mill,stepSize }] },locale)
    expect(view.text.grind).toBe(locale === 'fr' ? expected.replace('.',',') : expected)
    expect(view.text.doseG).toBe(locale === 'fr' ? '18,5' : '18.5')
    expect(view.text.timeS).toBe('')
    expect(view.grinderId).toBe(view.options[0]!.id)
    expect(view.badge).toEqual({ key: 'shot.changedBadge',field: 'grind',from: '12' })
    for (const field of ['grind','doseG','yieldG'] as const)
      expect(parseDecimal(view.text[field],{ maxDecimals: 2 })).toEqual({ ok: true,value: field === 'grind' ? grind : data.recipe[field] })
  }
  for (const source of ['empty','unrated','suggestion'] as const) {
    const v = prefillView({ ...data,source,changed: null,suggestion: source === 'suggestion' ? keep : null },locale)
    expect(v.banner).toBe('shot.prefill.'+source)
    expect(v.badge).toBeNull()
  }
  const reversed = prefillView({ ...data,changed: null,flags: [{ kind: 'grind_direction_changed',from: 12,to: 13 },
    { kind: 'grind_out_of_range',value: 12,min: null,max: 11 }] },locale)
  expect(reversed.banner).toBe('shot.prefill.notApplied')
  expect(reversed.warnings.map(w => w.key)).toEqual(['shot.directionChangedHint','shot.grindOutOfRange'])
  for (const activeGrinders of [[],[mill]]) for (const previousGrind of [12,13]) {
    const archived = { ...data,activeGrinders,recipe: { ...data.recipe,grinderId: null,grind: null },
      flags: [{ kind: 'grinder_archived' as const,previousGrind,grinderName: 'Old' }] }
    const view = prefillView({ ...archived,changed: null },locale)
    expect(view.blocked).toBe(!activeGrinders.length)
    expect(view.text.grind).toBe('')
    expect(view.banner).toBe('shot.prefill.notApplied')
    expect(t(view.banner)).not.toMatch(/suggestion applied|suggestion appliquée/)
    const more = prefillView({ ...archived,changed: { variable: 'yield',from: 35 },
      suggestion: { ...adjust,variable: 'yield',reasonKey: 'sour',from: 35,to: 36.7 } },locale)
    expect(more.banner).toBe('shot.prefill.suggestion')
    expect(more.badge?.field).toBe('yieldG')
  }
})

for (const locale of ['en','fr'] as const) test('AC25 favourite F C R N '+locale,async () => {
  const t = await initI18n(locale)
  for (const mode of ['F','C','R','N']) {
    const archived = mode === 'R' || mode === 'N'
    const v = prefillView({ ...data,source: 'favourite',favourite,changed: null,suggestion: null,
      bag: { ...data.bag,coffee: { ...data.bag.coffee,name: 'Guji' } },
      activeGrinders: mode === 'N' ? [] : [mill],
      recipe: { ...data.recipe,grind: archived ? null : 12,grinderId: archived ? null : mill.id },
      flags: archived ? [{ kind: 'grinder_archived',previousGrind: 12,grinderName: 'Old' }]
        : mode === 'C' ? [{ kind: 'grind_out_of_range',value: 12,min: null,max: 10 }] : [] },locale)
    expect(t(v.banner,v.bannerParams)).toBe(locale === 'en' ? 'From your favourite for Guji.' : 'Repris de votre favori pour Guji.')
    expect(v.text).toEqual({ timeS: '',note: '',grind: archived ? '' : '12',doseG: (18.5).toLocaleString(locale),
      yieldG: (36.7).toLocaleString(locale) })
    expect(v.badge).toBeNull()
    expect(v.blocked).toBe(mode === 'N')
    expect(v.warnings).toEqual(archived ? [{ key: 'shot.grinderArchivedHint',value: '12',grinder: 'Old' }]
      : mode === 'C' ? [{ key: 'shot.grindOutOfRange',value: '12' }] : [])
  }
})

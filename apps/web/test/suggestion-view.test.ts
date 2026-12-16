import { expect,test } from 'vitest'
import { initI18n } from '../src/i18n/index'
import { suggestionView } from '../src/shots/suggestion-view'
import { detail,adjust,keep,favourite } from './shot-fixture'

for (const locale of ['en','fr'] as const) test('AC28 every headline, reason, amount and current action '+locale,async () => {
  const t = await initI18n(locale)
  const view = (changes: Partial<typeof detail>) => suggestionView({ ...detail,...changes },locale)!
  for (const [reasonKey,title] of [['sour','yieldUp'],['strong','yieldUp'],['weak','yieldDown'],['bitter','yieldDown']] as const) {
    for (const delta of [1,2]) {
      const to = title === 'yieldUp' ? 44+delta : 44-delta
      const v = view({ suggestion: { ...adjust,reasonKey,from: 44,to,variable: 'yield' } })
      expect(v).toMatchObject({ headline: 'sugg.adjust.'+title,reason: 'reason.'+reasonKey,params: { delta },
        change: { key: 'sugg.change.yield',from: '44',to: String(to) },primary: 'sugg.logNext',secondary: null })
      expect(t(v.reason,v.params).replaceAll(' ',' ')).toContain(delta+' g')
    }
  }
  for (const [doseG,yieldG,direction] of [[25,62.6,'high'],[25,37.4,'low'],[30,75.1,'high']] as const) {
    const v = view({ doseG,yieldG,suggestion: { ...adjust,variable: 'yield',reasonKey: 'ratio_off',from: yieldG,to: doseG*2 } })
    expect(v.params).toEqual({ direction })
    expect(t(v.reason,v.params)).toBe(locale === 'fr'
      ? 'Votre ratio était '+(direction === 'high' ? 'supérieur' : 'inférieur')+' de plus de 0,5 à votre ratio cible.'
      : 'Your ratio was more than 0.5 '+(direction === 'high' ? 'above' : 'below')+' your target ratio.')
  }
  expect(view({ suggestion: { ...adjust,from: 0.5,to: 0 },grinder: { ...detail.grinder,finerIs: 'lower' } }))
    .toMatchObject({ headline: 'sugg.adjust.grindFiner',change: { from: locale === 'fr' ? '0,5' : '0.5',to: '0' } })
  expect(view({ suggestion: { ...adjust,reasonKey: 'bitter_slow',to: 11 } }).headline).toBe('sugg.adjust.grindCoarser')
  const reversed = view({ grinder: { ...detail.grinder,finerIs: 'lower' } })
  expect(reversed).toMatchObject({ reversed: 'sugg.directionChanged',secondary: 'sugg.editRating' })
  expect(t('sugg.directionChanged')).toContain(locale === 'fr' ? 'Modifiez' : 'Edit')
  for (const reasonKey of ['dialled_in','limits_reached','balanced'] as const)
    expect(view({ suggestion: { ...keep,reasonKey } })).toMatchObject({ headline: 'sugg.keep',
      reason: 'reason.'+reasonKey,params: reasonKey === 'dialled_in' ? { overall: 3 } : {} })
  for (const [reasonKey,which] of [['grinder_archived','grinder'],['grinder_out_of_range','range'],['bag_archived','bag']] as const) {
    const suggestion = { ...keep,reasonKey }
    const v = view({ suggestion })
    expect(v).toMatchObject({ reason: 'reason.resolvedSince',params: { which },primary: 'sugg.logNext',secondary: null })
    expect(t(v.reason,v.params)).toMatch(/(That’s no longer the case|Ce n’est plus le cas)\.$/)
    expect(view({ suggestion,grinder: { ...detail.grinder,archivedAt: 'today',maxSetting: 10 },
      bag: { ...detail.bag,archivedAt: 'today' } }).reason).toBe('reason.'+reasonKey)
  }
  for (const [archivedAt,coffee] of [['today',null],[null,'today'],['today','today']] as const) {
    const bag = { ...detail.bag,archivedAt,coffee: { ...detail.bag.coffee,archivedAt: coffee } }
    for (const suggestion of [adjust,{ ...keep,reasonKey: 'bag_archived' },{ ...keep,reasonKey: 'grinder_archived' }] as const) {
      const v = view({ bag,suggestion })
      expect(v.primary).toBe('sugg.openNewBag')
      expect(v.secondary).toBe(coffee ? 'sugg.unarchiveCoffee' : 'sugg.unarchiveBag')
      if (suggestion.reasonKey === 'bag_archived') expect(v.reason).toBe(coffee ? 'reason.coffee_archived' : 'reason.bag_archived')
      else expect(v.unavailable?.which).toBe(coffee ? 'coffee' : 'bag')
      expect(view({ bag,suggestion,isNewestOnBag: false })).toMatchObject({ primary: 'common.back',
        older: 'sugg.olderShot',secondary: v.secondary })
    }
  }
})

test('AC26 primary action and favourite before and after promotion on every S12 state', () => {
  const dialled = { ...keep,reasonKey: 'dialled_in' as const }
  for (const active of [false,true]) {
    const view = (changes: Partial<typeof detail>) =>
      suggestionView({ ...detail,suggestion: dialled,...changes,coffeeFavourite: active ? favourite : null },'en')!
    const badge = active ? 'sugg.isFavourite' : null
    const button = active ? null : 'sugg.makeFavourite'
    expect(view({})).toMatchObject({ badge,button,primary: active ? 'sugg.logNext' : button,
      secondary: active ? null : 'sugg.logNext' })
    expect(view({ isNewestOnBag: false })).toMatchObject({ badge,button,primary: 'common.back',older: 'sugg.olderShot',secondary: null })
    for (const coffee of [true,false]) {
      const bag = { ...detail.bag,available: false,archivedAt: coffee ? null : 'today',
        coffee: { ...detail.bag.coffee,archivedAt: coffee ? 'today' : null } }
      expect(view({ bag })).toMatchObject({ badge,button,primary: 'sugg.openNewBag',
        secondary: coffee ? 'sugg.unarchiveCoffee' : 'sugg.unarchiveBag' })
    }
    for (const suggestion of [adjust,keep,{ ...adjust,reasonKey: 'ratio_off',variable: 'yield' },
      { ...adjust,reasonKey: 'sour',variable: 'yield' },{ ...keep,reasonKey: 'limits_reached' },
      { ...keep,reasonKey: 'grinder_out_of_range' }] as const)
      expect(view({ suggestion })).toMatchObject({ badge,button,primary: 'sugg.logNext' })
    for (const reasonKey of ['grinder_archived','bag_archived'] as const)
      for (const archivedAt of ['today',null]) {
        const bag = { ...detail.bag,archivedAt: reasonKey === 'bag_archived' ? archivedAt : null }
        expect(view({ suggestion: { ...keep,reasonKey },bag,grinder: { ...detail.grinder,archivedAt } }))
          .toMatchObject({ badge,button: null,primary: bag.archivedAt ? 'sugg.openNewBag' : 'sugg.logNext' })
      }
  }
})

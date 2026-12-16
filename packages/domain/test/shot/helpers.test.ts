import { expect, test } from 'vitest'
import { adjustmentDelta, defaultGrinderId, DomainInvariantError, grindDirectionChanged, grindFractionDigits,
  ratioDirection, sameBagPrefill, stepGrind, yieldRatio } from '../../src/index'

const mill = { id: 'g', name: 'Mill', stepSize: 1, finerIs: 'higher', archivedAt: null,
  minSetting: null, maxSetting: null } as const
const recipe = { grinderId: 'g', grind: 12, doseG: 18, yieldG: 36 }
const shot = { ...recipe, id: 's', createdAt: '', bagId: 'b', personId: 'p', timeS: 20, note: null }
const base = { shotId: 's', createdAt: '' }
const grind = { ...base, kind: 'adjust', variable: 'grind', reasonKey: 'sour_fast', from: 12, to: 13 } as const
const keep = { ...base, kind: 'keep', reasonKey: 'balanced' } as const
const more = { ...grind, variable: 'yield', reasonKey: 'sour', from: 36, to: 38 } as const

test('AC26 half-up ratios over all valid tenths and exact deltas', () => {
  expect([[8,17.4],[18,45.2],[18,36]].map(([d,y]) => yieldRatio(d!,y!))).toEqual([2.18,2.51,2])
  for (let d = 50; d <= 300; d++) for (let y = 50; y <= 1200; y++) {
    const exact = Number((200n * BigInt(y) + BigInt(d)) / (2n * BigInt(d))) / 100
    if (yieldRatio(d / 10,y / 10) !== exact) throw Error([d,y].join('/'))
  }
  expect([{ from: 44, to: 45 }, more, { from: 0.5, to: 0 }, { from: 12.25, to: 13.25 }]
    .map(adjustmentDelta)).toEqual([1,2,0.5,1])
  expect([more, { from: 44, to: 42 }].map(ratioDirection)).toEqual(['low','high'])
})

test('AC26 precision, direction, clamping, default grinder and bounds', () => {
  expect([1,0.5,0.25].map(grindFractionDigits)).toEqual([0,1,2].map(min => ({ min, max: 2 })))
  for (const finerIs of ['lower','higher'] as const) {
    const g = { ...mill, finerIs, stepSize: 0.25, minSetting: 11, maxSetting: 14 }
    for (const dir of ['finer','coarser'] as const) {
      const up = (dir === 'finer') === (finerIs === 'higher')
      expect(stepGrind(12.5,g,dir)).toBe(up ? 12.75 : 12.25)
      expect(stepGrind(up ? 14 : 11,g,dir)).toBeNull()
      expect(stepGrind(10,g,dir)).toBe(11)
      expect(stepGrind(15,g,dir)).toBe(14)
    }
    for (const s of [grind,{ ...grind, to: 12.2 },{ ...grind, reasonKey: 'bitter_slow', to: 11 }] as const)
      expect(grindDirectionChanged(s,g)).toBe(finerIs === 'lower')
    for (const s of [keep,more]) expect(grindDirectionChanged(s,g)).toBe(false)
  }
  expect(stepGrind(NaN,mill,'finer')).toBeNull()
  expect(stepGrind(0,mill,'coarser')).toBeNull()
  expect(stepGrind(1000,mill,'finer')).toBeNull()
  expect(stepGrind(12.25,mill,'finer')).toBe(13.25)
  const limit = { ...mill, maxSetting: 12.25 }
  expect(stepGrind(11.25,limit,'finer')).toBe(12.25)
  expect(stepGrind(12.25,limit,'finer')).toBeNull()
  expect([defaultGrinderId([],null),defaultGrinderId(['g'],'x'),defaultGrinderId(['g','h'],'h'),
    defaultGrinderId(['g','h'],'x')]).toEqual([null,'g','h',null])
})

test('AC26 every source rechecks the displayed grind, archive clears only grinder and grind', () => {
  for (const s of [grind,more,keep,null]) for (const finerIs of ['higher','lower'] as const) {
    const reversed = s === grind && finerIs === 'lower'
    const value = s === grind && !reversed ? 13 : 12
    const yieldG = s === more ? 38 : 36
    for (const [minSetting,maxSetting] of [[null,null],[null,12],[null,11],[13,null]] as const) {
      const g = { ...mill, finerIs, minSetting, maxSetting }
      const outside = value < (minSetting ?? 0) || value > (maxSetting ?? 1000)
      expect(sameBagPrefill(shot,s,g,[g])).toEqual({
        recipe: { ...recipe, grind: value, yieldG }, source: s ? 'suggestion' : 'unrated',
        changed: s?.kind === 'adjust' && !reversed ? { variable: s.variable, from: s.from } : null,
        flags: [...(reversed ? [{ kind: 'grind_direction_changed', from: 12, to: 13 }] : []),
          ...(outside ? [{ kind: 'grind_out_of_range', min: minSetting, max: maxSetting, value }] : [])],
      })
    }
    for (const active of [[],[{ id: 'other' }]]) {
      expect(sameBagPrefill(shot,s,{ ...mill,finerIs,archivedAt: 'today' },active)).toEqual({
        source: s ? 'suggestion' : 'unrated', recipe: { ...recipe, grinderId: null, grind: null, yieldG },
        changed: s === more ? { variable: 'yield', from: 36 } : null,
        flags: [{ kind: 'grinder_archived', previousGrind: value, grinderName: 'Mill' }],
      })
    }
  }
  for (const s of [{ ...grind,from: 11 },{ ...keep,shotId: 'x' },{ ...grind,shotId: 'x' }])
    expect(() => sameBagPrefill(shot,s,mill,[mill])).toThrow(DomainInvariantError)
  expect(() => sameBagPrefill(shot,null,{ ...mill,id: 'x',archivedAt: 'today' },[])).toThrow(DomainInvariantError)
  expect(() => sameBagPrefill(shot,null,mill,[])).toThrow(DomainInvariantError)
})

import type { Detail, NextShot } from '../src/shots/api'

const base = { id: 'g',archivedAt: null,version: 1,createdAt: '',updatedAt: '',hasShots: true }
export const mill = { ...base,name: 'Mill',stepSize: 1,finerIs: 'higher' as const,minSetting: null,maxSetting: null }
const bag = { ...base,openedDate: null,roastDate: null,available: true,
  coffee: { ...base,name: 'Name',roaster: 'Roaster' } }
export const adjust = { kind: 'adjust',variable: 'grind',from: 12,to: 13,reasonKey: 'sour_fast',createdAt: '' } as const
export const keep = { kind: 'keep',variable: null,from: null,to: null,reasonKey: 'balanced',createdAt: '' } as const
export const data: NextShot = { favourite: null,bag,activeGrinders: [mill],fromShot: base,source: 'suggestion',
  suggestion: adjust,recipe: { grinderId: 'g',grind: 13,doseG: 18.5,yieldG: 36.7 },
  flags: [],changed: { variable: 'grind',from: 12 } }
export const detail: Detail = { id: 's',createdAt: '',bagId: bag.id,bag,grinder: mill,grinderId: mill.id,
  grind: 12,doseG: 18,yieldG: 36,timeS: 20,note: null,isNewestOnBag: true,suggestion: adjust,
  rating: { taste: -1,strength: 0,overall: 3,opId: 'a',createdAt: '' } }

export const favourite = { id: 'f',shotId: detail.id,coffeeId: bag.coffee.id,activeFrom: '2026-10-01T12:00:00Z',
  replacedAt: null,coffee: bag.coffee,grinder: mill,shot: detail }

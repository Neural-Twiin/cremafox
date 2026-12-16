import { expect,test } from 'vitest'
import { choose, directionChanged, grind, initial, refresh, setGrind, step, submission, validate } from '../src/shots/shot-form-model'
import { data,mill } from './shot-fixture'

test('AC30 grinder drafts, refresh, bounds, direction basis, required selection and snapshot',() => {
  const other = { ...mill,id: 'h' }
  const d = { ...initial(data,'fr'),timeS: '27.5',options: [mill,other] }
  const g = { ...mill,finerIs: 'lower' as const,minSetting: 0,maxSetting: 10 }
  const changed = refresh(d,[g])
  expect(directionChanged(changed)).toBe(true)
  expect(validate(changed,data.bag).issues?.[0]?.code).toBe('grind_out_of_range')
  const restored = refresh(changed,[{ ...mill,minSetting: 11,maxSetting: 20 }])
  const body = validate(restored,data.bag).body!
  expect(body).toMatchObject({ appliedFinerIs: 'higher',grind: 13,doseG: 18.5,note: null,timeS: 27.5 })
  const typed = setGrind(d,'12')
  expect(validate(typed,data.bag).body).not.toHaveProperty('appliedFinerIs')
  expect(grind(step(typed,'finer','fr')!).basis).toBe('higher')
  const second = choose(typed,'h')
  expect(second.previous).toEqual({ value: '12',grinder: 'Mill' })
  expect(grind(second).text).toBe('')
  expect(grind(choose(second,'g')).text).toBe('12')
  const empty = refresh(typed,[])
  expect(validate(empty,data.bag).issues).toEqual([{ field: 'grinderId',code: 'required' }])
  expect(grind(refresh(empty,[mill])).text).toBe('12')
  expect(grind(choose(setGrind(refresh(empty,[mill,other]),'7'),'h')).text).toBe('7')
  const pending = submission(body)
  body.grind = 50
  expect(pending.body).toMatchObject({ grind: 13 })
  expect(pending.key).toMatch(/^[0-9a-f]{32}$/)
})

test.each(['en','fr'] as const)('AC30 decimal inputs and field errors in %s',locale => {
  const d = { ...initial(data,locale),timeS: '27',note: '  ' }
  for (const doseG of ['18,5','18.5']) {
    expect(validate({ ...d,doseG },data.bag).body).toMatchObject({ doseG: 18.5,note: null })
  }
  expect(validate({ ...d,doseG: '31' },data.bag).issues).toEqual([{ field: 'doseG',code: 'out_of_range' }])
})

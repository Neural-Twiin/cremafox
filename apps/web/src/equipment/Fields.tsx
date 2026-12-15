import { useEffect, useId, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { ValidationIssue } from '@crema/domain'
import type { Kind } from '../api/equipment'
import { label, message } from './form-models'
import type { Draft } from './edit-diff'

export function useFields(initial: Draft, validate: (values: Draft) => ValidationIssue[], frozen: boolean) {
  const { t } = useTranslation()
  const [draft, setDraft] = useState(initial)
  const [touched, touch] = useState<string[]>([])
  const [submitted, setSubmitted] = useState(false)
  const [server, setServer] = useState<Draft>({})
  const form = useRef<HTMLFormElement>(null)
  const focus = useRef(false)
  const id = useId()
  const errors = { ...Object.fromEntries(validate(draft).map(i => [i.field, message(t, i)])), ...server }
  useEffect(() => {
    if (!focus.current || frozen) return
    const first = form.current?.querySelector<HTMLElement>('[aria-invalid=true]')
    first?.closest('details')?.setAttribute('open', '')
    first?.focus()
    focus.current = false
  })
  function check(errors: Draft = {}) {
    focus.current = true
    setServer(errors)
    setSubmitted(true)
  }
  function reset(values: Draft) {
    setDraft(values)
    touch([])
    setServer({})
    setSubmitted(false)
  }
  function control(name: string, hint?: string) {
    const error = (submitted || touched.includes(name)) && errors[name]
    const field = id + name
    return {
      name, id: field, value: draft[name] ?? '',
      'aria-invalid': error ? true : undefined,
      'aria-describedby': [hint, error && field + '-error'].filter(Boolean).join(' ') || undefined,
      onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
        setDraft({ ...draft, [name]: event.target.value })
        setServer({})
      },
      onBlur: () => { if (!touched.includes(name)) touch([...touched, name]) },
    }
  }
  function problem(name: string) {
    return (submitted || touched.includes(name)) && errors[name]
      ? <p className="error" id={id + name + '-error'}>{errors[name]}</p> : null
  }
  function input(kind: Kind, name: string, optional = false, hint?: string) {
    const decimal = kind === 'grinders' && name !== 'name'
    return <div key={name} className="field">
      <label htmlFor={id + name}>{t(label(kind, name))}</label>
      {optional && <span className="badge">{t('common.optional')}</span>}
      {problem(name)}
      <input type={kind === 'bags' ? 'date' : 'text'} inputMode={decimal ? 'decimal' : undefined}
        {...control(name, hint)} required={!optional} readOnly={frozen} />
    </div>
  }
  const total = Object.keys(errors).length
  const summary = submitted && total > 0 && <p role="alert">{t('valid.errorSummary', { n: total })}</p>
  return { id, draft, setDraft, form, control, input, problem, summary, check, reset, frozen }
}
export type FormFields = ReturnType<typeof useFields>

export function GrinderFields({ form, changed }: { form: FormFields, changed: boolean }) {
  const { t } = useTranslation()
  const { input, id } = form
  const direction = form.control('finerIs', id + 'dial')
  return <>
    {input('grinders', 'name')}
    <fieldset>
      <legend>{t('grinder.finerLegend')}</legend>
      {form.problem('finerIs')}
      {(['lower', 'higher'] as const).map(value => <label key={value} className="choice direction">
        <input type="radio" required {...direction} id={direction.id + value} value={value} disabled={form.frozen}
          checked={direction.value === value} />
        <span>{t(value === 'lower' ? 'grinder.finerLower' : 'grinder.finerHigher')}</span>
      </label>)}
      <p className="hint" id={id + 'dial'}>{t('grinder.finerHint')}</p>
      {changed && <p role="status">{t('grinder.directionChangedHint')}</p>}
    </fieldset>
    <div className="field">
      {input('grinders', 'stepSize', false, id + 'step')}
      <p className="hint" id={id + 'step'}>{t('grinder.stepHint')}</p>
    </div>
    <div className="columns">
      {input('grinders', 'minSetting', true, id + 'bounds')}
      {input('grinders', 'maxSetting', true, id + 'bounds')}
    </div>
    <p className="hint" id={id + 'bounds'}>{t('grinder.boundsHint')}</p>
  </>
}

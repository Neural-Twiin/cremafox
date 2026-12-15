import { clamp, parseDecimal, SUPPORTED_LOCALES, validatePerson, type ValidationIssue } from '@crema/domain'
import { useEffect, useId, useRef, useState, type SubmitEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation, useNavigate } from 'react-router'
import { ApiError, errorKey, NetworkError, unauthorized, type Profile } from '../api/client'
import { formatIssue } from '../i18n/format-issue'
import { newCreationKey } from '../session/creation-key'
import { useSession } from '../session/session-context'
import { PersonChip } from '../shell/PersonChip'
import { Notice, TopBar } from '../shell/TopBar'
import { draftFor, formatRatio, ratioRule, sorted, step } from './person-form-model'

export function PersonForm() {
  const { t } = useTranslation()
  const { active, created, busy, phase, expired, api, locale, personalError, setBusy,
    activate, setActive, setNotice } = useSession()
  const navigate = useNavigate()
  const { state } = useLocation()
  const first = phase === 'first'
  const [draft, setDraft] = useState(() => draftFor(locale))
  const [loaded, setLoaded] = useState(!active)
  const [issues, setIssues] = useState<ValidationIssue[]>([])
  const [error, setError] = useState('')
  const [saved, setSaved] = useState(false)
  const [checkList, setCheckList] = useState<Profile[] | 'loading' | 'failed'>()
  const warning = useRef<HTMLParagraphElement>(null)
  const focusInvalid = useRef(false)
  const form = useRef<HTMLFormElement>(null)
  const id = useId()
  // shortcut: unconfirmed creates are not recovered across edits or reloads (owner decision, CREMA-7 round 7)
  const attempt = useRef<{ key: string, lastSentPayload: string }>(null)

  useEffect(() => {
    if (!active || loaded || expired) return
    let cancelled = false
    api.me(active.id).then(person => {
      if (cancelled) return
      setActive(person)
      setDraft(draftFor(person.language, person))
      setLoaded(true)
    }).catch(failure => {
      if (!cancelled && !personalError(failure)) setError(errorKey(failure))
    })
    return () => { cancelled = true }
  }, [active?.id, loaded, expired])

  useEffect(() => {
    if (focusInvalid.current && issues.length) {
      form.current?.querySelector<HTMLInputElement>('[aria-invalid=true]')?.focus()
      focusInvalid.current = false
    }
  }, [issues])

  async function reloadList() {
    setCheckList('loading')
    try {
      setCheckList(await api.people())
    } catch {
      setCheckList('failed')
    }
  }
  useEffect(() => {
    if (checkList && !expired) warning.current?.focus()
  }, [checkList, expired])

  async function save(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    setError('')
    setNotice(undefined)
    setSaved(false)
    focusInvalid.current = true
    const result = validatePerson(draft)
    if (!result.ok) {
      setIssues(result.issues)
      return
    }
    setIssues([])
    setBusy(true)
    try {
      if (active) {
        const person = await api.save(active.id, result.value)
        setActive(person)
        setDraft(draftFor(person.language, person))
        setSaved(true)
      } else {
        const lastSentPayload = JSON.stringify(result.value)
        if (attempt.current?.lastSentPayload !== lastSentPayload) {
          attempt.current = { key: newCreationKey(), lastSentPayload }
        }
        const profile = await api.create(result.value, attempt.current.key)
        await activate(profile)
      }
    } catch (failure) {
      if (unauthorized(failure) || (active && personalError(failure))) return
      if (failure instanceof ApiError && failure.status === 422) {
        attempt.current = null
        if (failure.details.issues?.length) setIssues(failure.details.issues)
        else setError('error.unexpected')
      } else if (!active && (failure instanceof NetworkError || failure instanceof ApiError && failure.status >= 500)) {
        await reloadList()
      } else setError(errorKey(failure))
    } finally {
      setBusy(false)
    }
  }

  type Field = keyof typeof draft
  function change(field: Field, value: string) {
    setDraft({ ...draft, [field]: value })
    setSaved(false)
    setIssues(issues.filter(issue => issue.field !== field))
  }
  function invalid(field: Field) {
    if (issues.some(issue => issue.field === field)) {
      return { 'aria-invalid': true, 'aria-describedby': id + '-error-' + field }
    }
  }
  function message(field: Field) {
    const issue = issues.find(item => item.field === field)
    return issue && <span className="error" id={id + '-error-' + field}>{formatIssue(t, issue)}</span>
  }
  function input(field: Field, inputMode: 'decimal' | 'numeric' | 'text') {
    return <input id={id + field} name={field} value={draft[field]} inputMode={inputMode}
      autoComplete={field === 'displayName' ? 'name' : undefined} required disabled={busy}
      onChange={event => change(field, event.target.value)} {...invalid(field)} />
  }
  const ratio = parseDecimal(draft.targetRatio, ratioRule)
  function adjust(up: boolean) {
    const value = ratio.ok ? ratio.value : ratioRule.default
    const disabled = up ? value >= ratioRule.max : value <= ratioRule.min
    return <button type="button" disabled={busy} aria-disabled={disabled}
      aria-label={t(up ? 'person.ratioUp' : 'person.ratioDown', { step })}
      onClick={() => {
        if (!disabled) change('targetRatio', formatRatio(clamp(value + (up ? step : -step),
          ratioRule.min, ratioRule.max), locale))
      }}>{up ? '+' : '−'}</button>
  }
  return <>
    {active ? <header>
      <button className="plain" disabled={busy} onClick={() => navigate(state?.from ?? '/', { replace: true })}>
        {t('common.back')}
      </button>
      <h1>{t('person.editTitle')}</h1>
      <PersonChip />
    </header> : <TopBar back={first || created ? undefined : () => navigate(-1)} />}
    <main>
      {!active && <h1>{t(first ? 'person.firstTitle' : 'person.addTitle')}</h1>}
      {first && !created && <p>{t('person.firstBody')}</p>}
      {!expired && <Notice />}
      {error && <div role="alert">
        {t(error)}
        {!loaded && <button onClick={() => window.location.reload()}>{t('common.reload')}</button>}
      </div>}
      {saved && <div role="status">{t('person.saved')}</div>}
      {!created && checkList && <section className="stack">
        <p ref={warning} role="alert" tabIndex={-1}>{t('person.createUnconfirmed')}</p>
        <h2>{t('person.checkListTitle')}</h2>
        {checkList === 'failed' && <div role="alert">
          {t('person.listUnavailable')}
          <button onClick={reloadList}>{t('person.reloadList')}</button>
        </div>}
        {Array.isArray(checkList) && <ul>{sorted(checkList, locale).map(p => <li key={p.id}>{p.displayName}</li>)}</ul>}
      </section>}
      {!!issues.length && <p role="alert">{t('valid.errorSummary', { n: issues.length })}</p>}
      {loaded && !created && <form method="post" ref={form} noValidate onSubmit={save}>
        <div className="field">
          <label htmlFor={id + 'displayName'}>{t('person.name')}</label>
          {input('displayName', 'text')}
          {message('displayName')}
        </div>
        <fieldset>
          <legend>{t('person.language')}</legend>
          <div className="columns">
            {SUPPORTED_LOCALES.map(lang => <label className="choice" key={lang} lang={lang}>
              <input type="radio" name="language" checked={draft.language === lang} value={lang}
                disabled={busy} onChange={() => change('language', lang)} {...invalid('language')} />
              <span>{t(lang === 'en' ? 'lang.toggle.toEn' : 'lang.toggle.toFr')}</span>
            </label>)}
          </div>
          {message('language')}
        </fieldset>
        <div className="field">
          <label htmlFor={id + 'targetRatio'}>{t('person.ratio')}</label>
          <div className="row ratio">
            <strong>{t('person.ratioPrefix')}</strong>
            {adjust(false)}{input('targetRatio', 'decimal')}{adjust(true)}
          </div>
          {message('targetRatio')}
          <p className="hint">{t('person.ratioHint')}</p>
        </div>
        <fieldset>
          <legend>{t('person.time')}</legend>
          <div className="columns">
            {(['targetTimeMinS', 'targetTimeMaxS'] as const).map(field => <div className="field" key={field}>
              <label htmlFor={id + field}>{t(field === 'targetTimeMinS' ? 'person.timeFrom' : 'person.timeTo')}</label>
              {input(field, 'numeric')}
              {message(field)}
            </div>)}
          </div>
        </fieldset>
        <p className="hint">{t('person.targetsHint')}</p>
        <button className="primary" type="submit" disabled={busy} aria-busy={busy}>
          {t(active ? 'common.save' : 'person.saveNew')}
        </button>
      </form>}
    </main>
  </>
}

import { useEffect,useId,useRef,useState,type SubmitEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Link,Navigate,Route,Routes,useNavigate,useParams } from 'react-router'
import { FIELD_RULES,parseDecimal,yieldRatio,type Person,type ValidationIssue } from '@crema/domain'
import { ApiError,errorKey } from '../api/client'
import { equipment,type GrinderRow } from '../api/equipment'
import { Layout,Load } from '../equipment/Layout'
import { useToast } from '../equipment/Toast'
import { formatIssue } from '../i18n/format-issue'
import { GrinderForm } from '../screens/GrinderForm'
import { useSession } from '../session/session-context'
import { shots,type NextShot,type Bag } from './api'
import { BagActions } from './BagActions'
import { decimal } from './number-format'
import { prefillView } from './prefill-view'
import { choose,directionChanged,grind,initial,refresh,selected,setGrind,step,submission,validate,type Draft } from './shot-form-model'
import { StaleBagNotice } from './StaleBagNotice'
import { unavailable } from './suggestion-view'

export function ShotForm() {
  const { bagId } = useParams()
  const { api,active } = useSession()
  const id = active!.id
  return <Load key={bagId} read={() => Promise.all([shots(api,id).next(bagId!),api.me(id)])}>
    {([data,me]) => data.bag.available ? <Form data={data} me={me} /> : <Navigate replace to={'/bags/'+bagId} />}
  </Load>
}

function Archived({ back,done }: { back: () => void,done: (row: GrinderRow) => void }) {
  const { t } = useTranslation()
  const { api,personalError } = useSession()
  const [error,warn] = useState('')
  const [busy,set] = useState(false)
  const [revision,reload] = useState(0)
  async function restore(g: GrinderRow) {
    set(true)
    try {
      const row = await equipment(api).archive(g,true)
      if ('finerIs' in row) done(row)
    } catch (e) {
      if (!personalError(e)) {
        warn(e instanceof ApiError && e.status === 409 ? 'sugg.changedMeanwhile' : errorKey(e))
        reload(n => n+1)
      }
    } finally { set(false) }
  }
  return <Load key={revision} back={back} read={async client => (await client.list('grinders')).filter(g => g.archivedAt)}>
    {rows => <Layout title={t('shot.showArchivedGrinders')} back={back}>
      {error && <p role="alert">{t(error)}</p>}
      {!rows.length && <p>{t('shot.noArchived')}</p>}
      {rows.map(g => <div className="card" key={g.id}>
        <strong>{g.name}</strong>
        <button disabled={busy} onClick={() => restore(g)}>{t('common.unarchive')}</button>
      </div>)}
    </Layout>}
  </Load>
}

const fields = { grind: 'shot.grind',doseG: 'shot.dose',yieldG: 'shot.yield',timeS: 'shot.time',note: 'shot.note' }
function Form({ data,me }: { data: NextShot,me: Person }) {
  const { t } = useTranslation()
  const { api,active,locale,personalError } = useSession()
  const { show,toast } = useToast()
  const client = equipment(api)
  const navigate = useNavigate()
  const child = useParams()['*']
  const id = useId()
  const form = useRef<HTMLFormElement>(null)
  const view = prefillView(data,locale)
  const [d,set] = useState(() => initial(data,locale))
  const [bag,update] = useState<Bag>(data.bag)
  const [busy,wait] = useState(false)
  const [pending,freeze] = useState<ReturnType<typeof submission>>()
  const [stale,mark] = useState(false)
  const [gone,deleted] = useState(false)
  const [notice,warn] = useState('')
  const [review,confirm] = useState(false)
  const [touched,touch] = useState<string[]>(data.flags.some(f => f.kind === 'grind_out_of_range') ? ['grind'] : [])
  const [submitted,attempt] = useState(false)
  const [refused,setRefused] = useState<ValidationIssue[]>([])
  const [last,remember] = useState('')
  const [beforeStep,rememberStep] = useState('')
  const disabled = busy || !!pending
  const grinder = selected(d)
  const text = grind(d).text
  const none = d.options.length === 0
  const which = unavailable(bag)
  const path = '/bags/'+bag.id
  const here = path+'/shots/new'
  useEffect(() => {
    if (stale || gone || which || notice || pending) {
      form.current?.querySelector('[role=alert]')?.scrollIntoView({ block: 'center' })
    }
  }, [stale,gone,which,notice,pending])
  const range = (min: number | null,max: number | null) => t('grinder.range.'+
    (min === null ? 'max' : max === null ? 'min' : 'both'),{ min: decimal(locale,min),max: decimal(locale,max) })

  function errors(draft: Draft) {
    const result: Record<string,string> = {}
    for (const issue of [...refused,...(validate(draft,bag).issues ?? [])]) {
      result[issue.field] = issue.field === 'grinderId' ? t('shot.chooseGrinder')
        : issue.code === 'grind_out_of_range' ? t('shot.grindOutOfRange',{
          value: grind(draft).text,range: range(issue.min,issue.max) }) : formatIssue(t,issue)
    }
    return result
  }
  const issues = errors(d)
  const focus = (field: string) => requestAnimationFrame(() => {
    const element = form.current?.querySelector<HTMLElement>('[name='+field+']')
    element?.focus()
    element?.scrollIntoView({ block: 'center' })
  })
  function report(e: unknown) {
    if (!personalError(e)) warn(errorKey(e))
  }
  async function run(action: () => Promise<void>) {
    wait(true)
    warn('')
    try { await action() } catch (e) { report(e) } finally { wait(false) }
  }
  async function loadBag(conflict = false) {
    try {
      update(await client.read('bags',bag.id))
      mark(false)
      if (conflict) warn('sugg.changedMeanwhile')
    } catch (e) {
      if (e instanceof ApiError && e.status === 404) deleted(true)
      else throw e
    }
  }
  function apply(next: Draft,changed = false) {
    setRefused(old => old.filter(issue => issue.field !== 'grind'))
    const reversal = changed || directionChanged(next)
    set(reversal ? setGrind(next,grind(next).text) : next)
    confirm(reversal)
    if (reversal) focus('grind')
    if (next.id !== d.id) {
      rememberStep('')
      if (!next.id && d.id) remember(d.id)
    }
  }
  async function refreshList(prefer = d.id || last,added?: GrinderRow) {
    const options = await client.list('grinders',true)
    const next = refresh(d,options,prefer)
    if (next.id && validate(next,bag).issues?.some(i => i.code === 'grind_out_of_range')) {
      touch(old => [...old,'grind'])
    }
    apply(next)
    if (added && !next.id) warn('shot.grinderGone')
  }
  function returnWith(row: GrinderRow) {
    void navigate(here,{ replace: true })
    void run(() => refreshList(row.id,row))
  }
  async function missing(deleted: boolean) {
    apply(refresh(d,d.options.filter(g => g.id !== d.id)))
    await refreshList(d.id)
    warn(deleted ? 'shot.grinderGone' : 'error.archived_equipment.grinder')
  }
  async function refetch(reversed = false) {
    let row
    try { row = await client.read('grinders',d.id) }
    catch (e) {
      if (e instanceof ApiError && e.status === 404) return missing(true)
      throw e
    }
    if (row.archivedAt) return missing(false)
    const next = refresh(d,d.options.map(g => g.id === row.id ? row : g))
    apply(next,reversed)
    if (!reversed && !directionChanged(next)) return next
  }
  async function save() {
    setRefused([])
    let request = pending
    if (!request) {
      let draft = d
      if (validate(d,bag).issues?.some(i => i.code === 'grind_out_of_range')) {
        const current = await refetch()
        if (!current) return
        draft = current
      }
      const result = validate(draft,bag)
      if (!result.body) {
        attempt(true)
        focus(result.issues[0]!.field)
        return
      }
      request = submission(result.body)
    }
    try {
      const shot = await shots(api,active!.id).log(request.body,request.key)
      const destination = '/shots/'+shot.id+'/rate'
      show({ key: 'shot.saved',name: '' },destination)
      void navigate(destination,{ replace: true })
    } catch (e) {
      if (!(e instanceof ApiError) || e.status >= 500) return freeze(request)
      if (personalError(e)) return
      freeze(undefined)
      if (e.code === 'stale_version') mark(true)
      else if (e.code === 'grinder_direction_changed') await refetch(true)
      else if (e.code === 'archived_equipment' || e.status === 404) {
        if (e.details.which === 'grinder') await missing(e.status === 404)
        else if (e.status === 404) deleted(true)
        else await loadBag()
      } else if (e.details.issues?.some(i => i.code === 'grind_out_of_range')) {
        const current = await refetch()
        if (current) {
          attempt(true)
          focus('grind')
          if (!errors(current).grind) warn('sugg.changedMeanwhile')
        }
      } else if (e.code === 'validation_failed' && e.details.issues?.length &&
        e.details.issues.every(issue => Object.hasOwn(fields,issue.field))) {
        setRefused(e.details.issues)
        attempt(true)
        focus(e.details.issues[0]!.field)
      } else throw e
    }
  }

  function send(e: SubmitEvent) {
    e.preventDefault()
    if (!busy && !none && !gone && !stale && !which) void run(save)
  }
  function problem(field: string) {
    return (submitted || touched.includes(field)) ? issues[field] : undefined
  }
  function button(dir: 'finer' | 'coarser') {
    const base = review && beforeStep ? setGrind(d,beforeStep) : d
    const next = step(base,dir,locale)
    return <button type="button" aria-disabled={!next} disabled={disabled || none}
      onClick={() => {
        if (!next) return
        rememberStep(grind(base).text)
        apply(next)
      }}>{t('shot.'+dir)}</button>
  }
  function field(name: keyof typeof fields) {
    const value = name === 'grind' ? text : d[name]
    const error = problem(name)
    const badge = !review && view.badge?.field === name && view.text[name] === value && (name !== 'grind' || d.id === view.grinderId)
    return <div className="field">
      <label htmlFor={id+name}>{t(fields[name])}</label>
      {name === 'note' && <span className="badge">{t('common.optional')}</span>}
      {badge && <span className="badge">{t('shot.changedBadge',{ from: view.badge!.from })}</span>}
      {error && <p className="error" id={id+name+'-error'}>{error}</p>}
      <div className="row">
        {name === 'grind' && button('coarser')}
        <input name={name} id={id+name} type="text" inputMode={name === 'note' ? 'text' : 'decimal'}
          value={value} required={name !== 'note'} readOnly={disabled} disabled={none && name === 'grind'}
          aria-invalid={error ? true : undefined}
          aria-describedby={[name === 'grind' && id+'hints',error && id+name+'-error'].filter(Boolean).join(' ') || undefined}
          onBlur={() => touch(old => [...new Set([...old,name])])}
          onChange={e => {
            if (name === 'grind') { apply(setGrind(d,e.target.value)); rememberStep('') }
            else {
              setRefused(old => old.filter(issue => issue.field !== name))
              set({ ...d,[name]: e.target.value })
            }
          }} />
        {name === 'grind' && button('finer')}
      </div>
    </div>
  }
  const dose = parseDecimal(d.doseG,FIELD_RULES.doseG)
  const out = parseDecimal(d.yieldG,FIELD_RULES.yieldG)
  const ratio = dose.ok && out.ok && dose.value > 0 ? yieldRatio(dose.value,out.value) : null
  const refreshButton = <button type="button" className="plain" disabled={disabled}
    onClick={() => run(() => refreshList())}>{t('shot.refreshGrinders')}</button>
  return <>
    <div hidden={!!child}>
      <Layout title={t('shot.title')} back={() => navigate(path)}>
        <form ref={form} className="shot-form" aria-label={t('shot.title')} onSubmit={send} noValidate>
          {toast?.key === 'edit.saved' && <p role="status">{t(toast.key,{ name: toast.name })}</p>}
          {notice && <p role="alert">{t(notice)}</p>}
          {stale && <StaleBagNotice busy={busy} load={() => run(() => loadBag())} />}
          {gone && <div role="alert">{t('shot.bagGone')}<Link to="/bags/new">{t('sugg.openNewBag')}</Link></div>}
          {which && <div role="alert">
            {t('error.archived_equipment.'+which)}
            <BagActions bag={bag} reload={conflict => run(() => loadBag(conflict))} />
          </div>}
          {submitted && !none && Object.keys(issues).length > 0 && <div role="alert">
            {t('valid.errorSummary',{ n: Object.keys(issues).length })}
            {Object.entries(issues).map(([key,message]) => <span key={key}>{message}</span>)}
          </div>}
          <div className={bag.coffee.id === data.bag.coffee.id ? 'card' : 'card review'}>
            <strong>{bag.coffee.name}</strong><span>{bag.coffee.roaster}</span>
            {bag.openedDate && <span>{t('bagDetail.opened',{ date: bag.openedDate })}</span>}
            {bag.roastDate && <span>{t('bagDetail.roasted',{ date: bag.roastDate })}</span>}
          </div>
          <div role="status">{t(view.banner,view.bannerParams)}
            {data.source === 'unrated' && <Link to={'/shots/'+data.fromShot!.id+'/rate'}>{t('shot.prefill.rateIt')}</Link>}
          </div>
          {none ? <div className="duplicate stack">
            <h2>{t('shot.noGrinderTitle')}</h2><p>{t('shot.noGrinderBody')}</p>
            <Link to={here+'/add-grinder'} state={{ from: here }}>{t('grinder.add')}</Link>
            <Link to={here+'/unarchive-grinder'}>{t('shot.showArchivedGrinders')}</Link>
            {refreshButton}
          </div> : <div className="field">
            <div className="row"><label htmlFor={id+'picker'}>{t('shot.grinder')}</label>{refreshButton}</div>
            {problem('grinderId') && <p className="error" id={id+'choose'}>{problem('grinderId')}</p>}
            <select name="grinderId" id={id+'picker'} value={d.id} disabled={disabled} required
              aria-invalid={problem('grinderId') ? true : undefined}
              aria-describedby={problem('grinderId') ? id+'choose' : undefined}
              onChange={e => { warn(''); apply(choose(d,e.target.value)) }}>
              <option value="">{t('shot.chooseGrinder')}</option>
              {d.options.map(g => <option value={g.id} key={g.id}>{g.name}</option>)}
            </select>
          </div>}
          {field('grind')}
          <div id={id+'hints'} className="hint">
            {review && <p role="alert">{t('shot.directionChangedOnForm',{ value: text })}</p>}
            {!text && d.previous && <p>{t('shot.grindFromOtherGrinder',{ ...d.previous })}</p>}
            {!review && !d.previous && view.warnings.map(w => w.key !== 'shot.grindOutOfRange' &&
              (!grinder || (d.id === view.grinderId && text === view.text.grind)) && <p key={w.key}>{t(w.key,{ ...w })}</p>)}
          </div>
          <div className="columns">{field('doseG')}{field('yieldG')}</div>
          <div className="columns">{field('timeS')}
            <div className="hint">
              <p>{t(ratio === null ? 'shot.ratioTarget' : 'shot.ratio',{
                ratio: decimal(locale,ratio),target: decimal(locale,me.targetRatio) })}</p>
              <p>{t('shot.timeTarget',{ min: me.targetTimeMinS,max: me.targetTimeMaxS })}</p>
            </div>
          </div>
          {field('note')}
          {pending && <p role="alert">{t('create.unconfirmed')}</p>}
          {none && <p id={id+'blocked'}>{t('shot.saveBlockedNoGrinder')}</p>}
          <button type="submit" className="primary" disabled={busy || none || gone || !!which || stale}
            aria-describedby={none ? id+'blocked' : undefined}>{t(pending ? 'common.tryAgain' : 'shot.save')}</button>
        </form>
      </Layout>
    </div>
    {child && <Routes>
      <Route path="add-grinder" element={<GrinderForm onSaved={returnWith} />} />
      <Route path="unarchive-grinder" element={<Archived back={() => navigate(here,{ replace: true })} done={returnWith} />} />
      <Route path="*" element={<Navigate replace to={here} />} />
    </Routes>}
  </>
}

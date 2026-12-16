import { useId,useRef,useState,type SubmitEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Link,useNavigate,useParams } from 'react-router'
import { errorKey } from '../api/client'
import { Layout,Load } from '../equipment/Layout'
import { useToast } from '../equipment/Toast'
import { useSession } from '../session/session-context'
import { shots,type Answers,type Detail } from './api'
import { decimal,summary } from './number-format'
import { ratingSubmission,ratingResult,type RatingState } from './rating-submission'
import { scoreKey } from './suggestion-view'

const groups = ['taste','strength','overall'] as const
const choices = { taste: [-2,-1,0,1,2],strength: [-1,0,1],overall: [1,2,3,4,5] }

export function RateShot({ saved }: { saved: (detail: Detail) => void }) {
  const { shotId } = useParams()
  const { api,active } = useSession()
  const [revision,reload] = useState(0)
  return <Load key={shotId!+revision} read={() => shots(api,active!.id).read(shotId!)}>
    {shot => <Rating shot={shot} saved={saved} changed={!!revision} reload={() => reload(n => n+1)} />}
  </Load>
}

function Rating({ shot,saved,changed,reload }: {
  shot: Detail,saved: (detail: Detail) => void,changed: boolean,reload: () => void
}) {
  const { api,active,locale,personalError } = useSession()
  const { t } = useTranslation()
  const { toast } = useToast()
  const navigate = useNavigate()
  const [answers,set] = useState<Partial<Answers>>(shot.rating ?? {})
  const [state,update] = useState<RatingState>({ phase: 'editing' })
  const [attempted,attempt] = useState(false)
  const [error,warn] = useState('')
  const form = useRef<HTMLFormElement>(null)
  const id = useId()
  const locked = state.phase !== 'editing' && state.phase !== 'invalid'
  const retry = state.phase === 'unconfirmed'
  async function send(e: SubmitEvent) {
    e.preventDefault()
    if (locked && !retry && state.phase !== 'sessionExpired') return
    attempt(true)
    const missing = groups.find(field => answers[field] === undefined)
    if (missing) {
      form.current?.querySelector<HTMLInputElement>('input[name='+missing+']')?.focus()
      return
    }
    warn('')
    const pending = ratingSubmission(state,answers as Answers,shot.rating?.opId ?? null)
    update(pending)
    const result = await shots(api,active!.id).rate(shot.id,pending.body,pending.opId)
      .catch((e: unknown) => e instanceof Error ? e : new Error())
    const next = ratingResult(pending,result)
    update(next)
    if (next.phase === 'reload') reload()
    else if (next.phase === 'saved') {
      saved(next.detail)
      void navigate('/shots/'+shot.id+'/suggestion',{ replace: true })
    } else if (!personalError(result) && next.phase === 'invalid') warn(errorKey(result))
  }
  return <Layout title={t('rate.title')} back={() => navigate('/bags/'+shot.bagId)}>
    {toast?.key === 'shot.saved' && <p role="status">{t('shot.saved')}</p>}
    <div className="shot-summary">
      <strong>{shot.bag.coffee.name}</strong>
      <p>{t('rate.summary',{ ...summary(locale,shot),grind: decimal(locale,shot.grind,shot.grinder.stepSize) })}</p>
    </div>
    <form className="scores" ref={form} aria-label={t('rate.title')} noValidate onSubmit={send}>
      {changed && <p role="alert">{t('rate.changedMeanwhile')}</p>}
      {groups.map(field => {
        const missing = attempted && answers[field] === undefined
        return <fieldset key={field} disabled={locked} aria-describedby={missing ? id+field : undefined}>
          <legend>{t('rate.'+field)}</legend>
          {missing && <p className="error" id={id+field}>{t('rate.missing',{ field: t('rate.'+field) })}</p>}
          <div className={'segments '+field}>{choices[field].map(n => {
            const label = t(scoreKey(field,n),{ n })
            return <label key={n} className="choice">
              <input type="radio" required name={field} value={n} checked={answers[field] === n}
                aria-label={label} onChange={() => set({ ...answers,[field]: n })} />
              <span>{field === 'overall' ? n : label}</span>
            </label>
          })}</div>
          {field === 'overall' && <div className="row hint">
            <span>{t('rate.options.overall.low')}</span><span>{t('rate.options.overall.high')}</span>
          </div>}
        </fieldset>
      })}
      {retry && <p role="alert">{t('rate.unconfirmed')}</p>}
      {error && <p role="alert">{t(error)}</p>}
      <button type="submit" className="primary" disabled={state.phase === 'sending'}>
        {t(retry ? 'common.tryAgain' : shot.rating ? 'rate.update' : 'rate.save')}
      </button>
      <Link to="/" className="plain" replace>{t('rate.later')}</Link>
    </form>
  </Layout>
}

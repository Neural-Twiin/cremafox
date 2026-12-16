import { FavouriteMark } from '../favourites/FavouriteMark'
import { favourites } from '../favourites/api'
import { coffeeIdentityKey, normaliseCoffeeText, validateBag, validateCoffee } from '@crema/domain'
import { useState, type SubmitEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation, useNavigate } from 'react-router'
import { ApiError, errorKey, unauthorized } from '../api/client'
import { equipment, expected, nameOf, type Summary } from '../api/equipment'
import { Badge, Layout, Load } from '../equipment/Layout'
import { useFields } from '../equipment/Fields'
import { draftFor, fields } from '../equipment/form-models'
import { useToast } from '../equipment/Toast'
import { useCreate } from '../equipment/use-create'
import { useSession } from '../session/session-context'

function today() {
  const now = new Date()
  return new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10)
}
const identity = (c: Summary) => coffeeIdentityKey(c.roaster, c.name)
const absent = (error: unknown) => error instanceof ApiError && error.status === 404

export function OpenBag() {
  const { state } = useLocation()
  const navigate = useNavigate()
  const back = () => navigate(state?.from ?? '/')
  const { api,active } = useSession()
  return <Load back={back} failure="error.loadFailed" read={client =>
    Promise.all([client.list('coffees'),favourites(api,active!.id).list()])}>
    {([rows,list]) => <Opening initial={rows} back={back} stars={new Set(list.map(f => f.coffeeId))} />}
  </Load>
}

type Selection = { coffee: Summary, fromDraft: boolean }
function Opening({ initial, back, stars }: { stars: Set<string>, initial: Summary[], back: () => void }) {
  const { t } = useTranslation()
  const { api, locale } = useSession()
  const client = equipment(api)
  const navigate = useNavigate()
  const { show } = useToast()
  const [list, setList] = useState(initial)
  const [query, search] = useState('')
  const [step, setStep] = useState<'pick' | 'new' | 'existing'>('pick')
  const [selected, select] = useState<Selection>()
  const [offer, setOffer] = useState<Selection>()
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const create = useCreate('bags', item => {
    if (!('coffeeId' in item)) return
    const destination = '/bags/' + item.id + '/shots/new'
    show({ key: 'edit.saved', name: nameOf(item) }, destination)
    void navigate(destination, { replace: true })
  })
  const form = useFields({ ...draftFor('coffees', locale), roastDate: '', openedDate: today() }, draft => {
    const dates = validateBag(draft)
    const names = validateCoffee(draft)
    return [...(step === 'new' && !names.ok ? names.issues : []), ...(dates.ok ? [] : dates.issues)]
  }, busy || create.frozen)
  const { draft } = form
  const key = coffeeIdentityKey(draft.roaster!, draft.name!)
  const match = step === 'new' && draft.roaster?.trim() && draft.name?.trim()
    ? list.find(c => identity(c) === key) : undefined
  const full = (coffee: Summary) => t('coffee.fullName', { roaster: coffee.roaster, name: coffee.name })
  const duplicate = (step !== 'new' ? offer : undefined) ?? (match ? { coffee: match, fromDraft: true } : undefined)
  const filter = normaliseCoffeeText(query)
  const matches = list.filter(c => filter
    ? normaliseCoffeeText(c.roaster + ' ' + c.name).includes(filter) : !c.archivedAt)

  function go(next: typeof step, choice?: Selection) {
    setStep(next)
    select(choice)
    setOffer(undefined)
    setNotice('')
    form.reset(draft)
    window.scrollTo(0, 0)
  }

  async function gone(name: string) {
    go('pick')
    search('')
    setList([])
    setList(await client.list('coffees'))
    setNotice(t('bag.coffeeGone', { name }))
  }

  async function renamed() {
    const fresh = await client.list('coffees')
    setList(fresh)
    go('new')
    if (!fresh.some(c => identity(c) === key)) setNotice(t('bag.duplicateGone'))
  }

  async function recheck(id: string, fromDraft: boolean, previous: string, changed = false) {
    let coffee
    try { coffee = await client.read('coffees', id) }
    catch (error) {
      if (absent(error)) return gone(previous)
      throw error
    }
    if (fromDraft && identity(coffee) !== key) return renamed()
    const choice = { coffee, fromDraft }
    setList(rows => [coffee, ...rows.filter(c => c.id !== id)])
    if (changed && !coffee.archivedAt) {
      go('existing', choice)
      setNotice(t('error.coffee_changed', { name: full(coffee) }))
    } else {
      setOffer(choice)
      if (step === 'existing') select(choice)
    }
  }

  async function run(action: () => Promise<void>) {
    if (busy) return
    setBusy(true)
    setNotice('')
    try { await action() }
    catch (error) {
      if (!unauthorized(error)) setNotice(t(errorKey(error)))
    } finally { setBusy(false) }
  }

  async function open(choice?: Selection) {
    const dates = validateBag(draft)
    const names = validateCoffee(draft)
    if (!dates.ok || (!choice && !names.ok)) return form.check()
    const target = choice ? expected(choice.coffee) : names.ok ? { newCoffee: names.value } : undefined
    try {
      await create.send({ ...target, ...dates.value })
    } catch (error) {
      if (!(error instanceof ApiError)) throw error
      const id = error.details.coffeeId
      const previous = choice?.coffee.name ?? draft.name!
      if (error.code === 'coffee_gone') return gone(previous)
      if (error.code === 'coffee_changed' && choice?.fromDraft) return renamed()
      if (id && ['coffee_exists', 'coffee_archived', 'coffee_changed'].includes(error.code)) {
        return recheck(id, choice?.fromDraft ?? true, previous, error.code === 'coffee_changed')
      }
      if (error.code === 'created_then_deleted') setNotice(t('create.deletedSince'))
      else if (error.code === 'idempotency_key_retired') setNotice(t(error.messageKey))
      else throw error
    }
  }

  async function chooseCoffee({ coffee, fromDraft }: Selection) {
    if (coffee.archivedAt) {
      try {
        const result = await client.archive(coffee, true)
        if ('roaster' in result) coffee = result
      } catch (error) {
        if (absent(error)) return gone(coffee.name)
        if (error instanceof ApiError && error.code === 'stale_version') {
          return recheck(coffee.id, fromDraft, coffee.name)
        }
        throw error
      }
      setList(rows => rows.map(c => c.id === coffee.id ? coffee : c))
    }
    const choice = { coffee, fromDraft }
    go('existing', choice)
    if (step === 'existing' && offer) await open(choice)
  }

  function prompt(choice: Selection) {
    const { coffee } = choice
    return <div className="duplicate stack">
      {coffee.archivedAt && <Badge />}
      <p role="status">{t('coffee.duplicate', { name: coffee.name, roaster: coffee.roaster })}</p>
      <button type="button" disabled={form.frozen} onClick={() => run(() => chooseCoffee(choice))}>
        {t(coffee.archivedAt ? 'coffee.unarchiveAndUse' : 'coffee.useExisting')}
      </button>
    </div>
  }
  function save(event: SubmitEvent) {
    event.preventDefault()
    if (!duplicate) void run(() => open(selected))
  }
  const picking = step === 'pick'
  return <Layout title={t(picking ? 'bag.pickTitle' : 'bag.formTitle')}
    back={picking || create.retry ? back : () => go('pick')}>
    {notice && <p role="alert">{notice}</p>}
    {picking ? <>
      <search className="field">
        <label htmlFor={form.id}>{t('bag.search')}</label>
        <input id={form.id} type="search" value={query} disabled={busy} onChange={event => search(event.target.value)} />
      </search>
      <button className="primary" disabled={busy} onClick={() => go('new')}>{t('bag.newCoffee')}</button>
      {offer && prompt(offer)}
      <ul className="records">
        {matches.filter(c => c.id !== offer?.coffee.id).map(coffee => <li className="card" key={coffee.id}>
          {coffee.archivedAt ? <>
            <strong>{stars.has(coffee.id) && <FavouriteMark />}{full(coffee)}</strong><Badge />
            <button disabled={busy} onClick={() => run(() => chooseCoffee({ coffee, fromDraft: false }))}>
              {t('coffee.unarchiveAndUse')}
            </button>
          </> : <button disabled={busy} onClick={() => go('existing', { coffee, fromDraft: false })}>
            {stars.has(coffee.id) && <FavouriteMark />}{full(coffee)}
          </button>}
        </li>)}
      </ul>
    </> : <form noValidate ref={form.form} onSubmit={save}>
      {form.summary}
      {create.retry && <p role="alert">{t('create.unconfirmed')}</p>}
      {selected ? <strong>{full(selected.coffee)}</strong> : <>
        {form.input('coffees', 'roaster')}
        {form.input('coffees', 'name')}
      </>}
      {duplicate && prompt(duplicate)}
      {!selected && <details>
        <summary>{t('common.moreDetails')}</summary>
        <div className="stack">{fields.coffees.slice(2).map(field => form.input('coffees', field, true))}</div>
      </details>}
      <div className="columns">
        {form.input('bags', 'roastDate', true)}
        {form.input('bags', 'openedDate', true)}
      </div>
      <button className="primary" type="submit" disabled={busy || !!duplicate} aria-busy={busy}>
        {t(create.retry ? 'common.tryAgain' : 'bag.save')}
      </button>
    </form>}
  </Layout>
}

import { useState, type SubmitEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation, useNavigate } from 'react-router'
import { ApiError, errorKey, unauthorized } from '../api/client'
import { equipment, kindOf, nameOf, type GrinderRow, type Item, type Summary } from '../api/equipment'
import { useSession } from '../session/session-context'
import { DeleteFlow } from './DeleteFlow'
import { editDiff, type Edits } from './edit-diff'
import { GrinderFields, useFields } from './Fields'
import { draftFor, editModel, fields, label, validate } from './form-models'
import { Badge, Layout } from './Layout'
import { EditsCard, StaleVersionDialog } from './StaleVersionDialog'
import { Toast, useToast } from './Toast'
import { useArchiveActions } from './use-archive-actions'
import { useCreate } from './use-create'

export function Editor({ initial, coffees = [], onSaved }: { onSaved?: (row: GrinderRow) => void, initial?: Item, coffees?: Summary[] }) {
  const { api, locale } = useSession()
  const { t } = useTranslation()
  const { state } = useLocation()
  const navigate = useNavigate()
  const { show } = useToast()
  const client = equipment(api)
  const [row, setRow] = useState(initial)
  const kind = row ? kindOf(row) : 'grinders'
  const [working, setWorking] = useState(false)
  const [error, setError] = useState('')
  const [dialog, setDialog] = useState<'confirm' | 'inUse' | 'stale' | 'deleted'>()
  const [previous, setPrevious] = useState<Edits>([])
  const bag = row && 'coffee' in row ? row : undefined
  const [options, setOptions] = useState(coffees)
  const available = bag ? [bag.coffee, ...options.filter(c => c.id !== bag.coffeeId)] : []
  const list = kind === 'grinders' ? '/grinders' : '/coffees'
  const parent = bag ? '/coffees/' + bag.coffeeId : kind === 'coffees' ? '/coffees/' + row!.id : list
  const archive = useArchiveActions((_, coffee) => {
    if (bag && coffee && 'roaster' in coffee) setRow({ ...bag, coffee })
  })
  const busy = working || archive.busy
  const leave = (path: string) => navigate(path, { replace: true, state: { all: state?.all } })
  function saved(item: Item) {
    if (onSaved && 'finerIs' in item) return onSaved(item)
    const destination = 'coffee' in item ? '/coffees/' + item.coffeeId : parent
    show({ key: 'edit.saved', name: nameOf(item) }, destination)
    void leave(destination)
  }
  const create = useCreate('grinders', saved)
  const loaded = draftFor(kind, locale, row)
  const form = useFields(loaded, values => {
    const result = validate[kind](values)
    return result.ok ? [] : result.issues
  }, busy || create.frozen)
  const { draft } = form
  const selected = available.find(c => c.id === draft.coffeeId)
  const edits = editDiff(loaded, draft, fields[kind]).map(({ field, value }) => ({
    field: t(label(kind, field)), value: field === 'coffeeId' && selected
      ? t('coffee.fullName', { ...selected }) : field === 'finerIs'
      ? t(value === 'lower' ? 'grinder.finerLower' : 'grinder.finerHigher') : value,
  }))

  async function recheck(target: Summary, code: string) {
    let current: Summary | undefined
    if (code !== 'coffee_gone') {
      try { current = await client.read('coffees', target.id) }
      catch (failure) { if (!(failure instanceof ApiError && failure.status === 404)) throw failure }
    }
    const refreshed = await client.list('coffees', true)
    const keep = current && !current.archivedAt
    setOptions(refreshed)
    form.setDraft({ ...draft, coffeeId: keep ? target.id : '' })
    const key = !current ? 'coffee_gone' : keep ? 'coffee_changed' : 'coffee_archived'
    form.check({ coffeeId: t('error.' + key, { name: t('coffee.fullName', { ...(current ?? target) }) }) })
  }

  async function run(operation: () => Promise<void>) {
    if (busy) return
    setWorking(true)
    setError('')
    show()
    try {
      await operation()
    } catch (failure) {
      if (unauthorized(failure)) return
      const code = failure instanceof ApiError ? failure.code : ''
      if (row && code === 'stale_version') setDialog('stale')
      else if (row && code === 'not_found') setDialog('deleted')
      else if (code === 'coffee_exists') form.check({ name: t('error.coffee_exists', { ...draft }) })
      else if (code === 'bag_has_shots') setError(t('error.bag_has_shots'))
      else if (selected && ['coffee_changed', 'coffee_archived', 'coffee_gone'].includes(code)) {
        try { await recheck(selected, code) }
        catch (failure) { if (!unauthorized(failure)) setError(t('equipment.loadFailed')) }
      } else if (code === 'in_use') setDialog('inUse')
      else if (code === 'created_then_deleted') setError(t('create.deletedSince'))
      else if (code === 'idempotency_key_retired') setError(t('error.idempotency_key_retired'))
      else setError(t(errorKey(failure)))
    } finally { setWorking(false) }
  }

  function save(event: SubmitEvent) {
    event.preventDefault()
    void run(async () => {
      if (!row) {
        const result = validate.grinders(draft)
        if (!result.ok) return form.check()
        return create.send(result.value)
      }
      const model = editModel(row, loaded, draft, selected)
      if (model.type === 'noChanges') return void leave(parent)
      if (model.type === 'missingCoffee') return form.check({ coffeeId: t('valid.coffee') })
      if (model.type !== 'save') return form.check()
      saved(await client.edit(row, model.changes))
    })
  }

  async function reload() {
    const latest = await client.read(kind, row!.id)
    if ('coffee' in latest) setOptions(await client.list('coffees', true))
    setPrevious(edits)
    setRow(latest)
    form.reset(draftFor(kind, locale, latest))
    setDialog(undefined)
  }
  async function change() {
    const next = await archive.change(row!, bag ? undefined : list)
    if (bag) {
      setRow(next)
      setDialog(undefined)
    } else void leave(list)
  }
  async function remove() {
    await client.remove(row!)
    const destination = bag ? parent : list
    show({ key: 'delete.done', name: nameOf(row!) }, destination)
    void leave(destination)
  }

  const title = row ? kind.slice(0, -1) + '.editTitle' : 'grinder.addTitle'
  return <Layout title={t(title)} back={() => leave(state?.from ?? parent)}>
    {row?.archivedAt && <Badge />}
    <EditsCard edits={previous} />
    <form ref={form.form} noValidate onSubmit={save}>
      {form.summary}
      {create.retry && <p role="alert">{t('create.unconfirmed')}</p>}
      {!dialog && error && <p role="alert">{error}</p>}
      {kind === 'grinders' && <GrinderFields form={form}
        changed={!!row && 'finerIs' in row && row.hasShots && row.finerIs !== draft.finerIs} />}
      {kind === 'coffees' && fields.coffees.map(field =>
        form.input('coffees', field, field !== 'name' && field !== 'roaster'))}
      {bag && <>
        {archive.notice && <p role="alert">{archive.notice}</p>}
        {bag.coffee.archivedAt && <div className="card">
          <strong>{t('coffee.fullName', { ...bag.coffee })}</strong>
          <p>{t('reason.coffee_archived')}</p>
          <button type="button" disabled={busy} onClick={() => archive.act(bag.coffee)}>{t('sugg.unarchiveCoffee')}</button>
        </div>}
        {bag.hasShots ? <div className="field">
          <strong>{t('coffee.fullName', { ...bag.coffee })}</strong>
          <p className="hint">{t('bag.coffeeLocked')}</p>
        </div> : <div className="field">
          <label htmlFor={form.id + 'coffeeId'}>{t('coffee.label')}</label>
          {form.problem('coffeeId')}
          <select required disabled={busy} {...form.control('coffeeId')}>
            <option value="" disabled>{t('bag.pickTitle')}</option>
            {available.map(c => <option key={c.id} value={c.id}>{t('coffee.fullName', { ...c })}</option>)}
          </select>
        </div>}
        <div className="columns">
          {form.input('bags', 'roastDate', true)}
          {form.input('bags', 'openedDate', true)}
        </div>
      </>}
      <button type="submit" className="primary" aria-busy={busy} disabled={busy}>
        {t(create.retry || error === t('error.network') ? 'common.tryAgain' : 'common.save')}
      </button>
    </form>
    {row && <>
      <button disabled={busy} onClick={() => run(change)}>{t(row.archivedAt ? 'common.unarchive' : 'common.archive')}</button>
      {kind === 'coffees' && !row.archivedAt && <p className="hint">{t('archive.coffeeNote')}</p>}
      <button className="danger" disabled={busy} onClick={() => { setError(''); setDialog('confirm') }}>{t('common.delete')}</button>
      {(dialog === 'stale' || dialog === 'deleted') && <StaleVersionDialog deleted={dialog === 'deleted'}
        busy={busy} name={nameOf(row)} edits={edits} error={error} reload={() => run(reload)} back={() => leave(list)} />}
      {(dialog === 'confirm' || dialog === 'inUse') && <DeleteFlow item={row} busy={busy} inUse={dialog === 'inUse'}
        close={() => { setDialog(undefined); setError('') }} error={error}
        confirm={() => run(dialog === 'inUse' ? change : remove)} />}
    </>}
    <Toast busy={busy} undo={() => run(change)} />
  </Layout>
}

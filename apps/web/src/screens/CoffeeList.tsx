import { FavouriteMark } from '../favourites/FavouriteMark'
import { favourites } from '../favourites/api'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { type CoffeeRow } from '../api/equipment'
import { Badge, Layout, Load } from '../equipment/Layout'
import { Toast } from '../equipment/Toast'
import { useArchiveActions } from '../equipment/use-archive-actions'
import { useSession } from '../session/session-context'

export function CoffeeList() {
  const { api,active } = useSession()
  return <Load failure="error.loadFailed" read={client =>
    Promise.all([client.list('coffees'),favourites(api,active!.id).list()])}>
    {([rows,list]) => <Coffees initial={rows} stars={new Set(list.map(f => f.coffeeId))} />}
  </Load>
}

function Coffees({ initial,stars }: { stars: Set<string>, initial: (CoffeeRow & { openBagCount: number })[] }) {
  const { t } = useTranslation()
  const { locale } = useSession()
  const [all, show] = useState(false)
  const [rows, set] = useState(initial)
  const { act, notice, busy } = useArchiveActions((id, result) => {
    set(previous => previous.flatMap(row => row.id !== id ? row :
      result && 'roaster' in result ? [{ ...row, ...result }] : []))
  })
  const { compare } = new Intl.Collator(locale)
  const visible = rows.filter(row => all || !row.archivedAt)
    .sort((a, b) => compare(a.roaster, b.roaster) || compare(a.name, b.name))
  return <Layout title={t('coffees.title')}>
    <Link to="/bags/new" state={{ from: '/coffees' }} className="primary">{t('home.openBag')}</Link>
    <button aria-pressed={all} onClick={() => show(!all)}>{t('common.showArchived')}</button>
    {notice && <p role="alert">{notice}</p>}
    <ul className="records">
      {visible.map(row => <li className="card" key={row.id}>
        <Link to={'/coffees/' + row.id}>
          <span className="hint">{row.roaster}</span>
          <strong>{stars.has(row.id) && <FavouriteMark />}{row.name}</strong>
          {row.archivedAt && <Badge />}
          <span className="hint">{t('coffees.bags', { n: row.openBagCount })}</span>
        </Link>
        {row.archivedAt && <button disabled={busy} onClick={() => act(row)}>{t('common.unarchive')}</button>}
      </li>)}
    </ul>
    <Toast busy={busy} undo={act} />
  </Layout>
}

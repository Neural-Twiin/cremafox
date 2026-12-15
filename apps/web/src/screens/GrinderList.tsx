import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation } from 'react-router'
import type { GrinderRow } from '../api/equipment'
import { Badge, Layout, Load } from '../equipment/Layout'
import { Toast } from '../equipment/Toast'
import { useArchiveActions } from '../equipment/use-archive-actions'
import { useSession } from '../session/session-context'

export function GrinderList() {
  return <Load read={client => client.list('grinders')}>{rows => <Grinders initial={rows} />}</Load>
}

function Grinders({ initial }: { initial: GrinderRow[] }) {
  const { t } = useTranslation()
  const { locale } = useSession()
  const { state } = useLocation()
  const [all, show] = useState(!!state?.all)
  const [rows, set] = useState(initial)
  const { act, notice, busy } = useArchiveActions((id, result) => {
    set(previous => previous.flatMap(row => row.id !== id ? row : result && 'finerIs' in result ? [result] : []))
  })
  function range({ minSetting, maxSetting }: GrinderRow) {
    const key = minSetting === null ? maxSetting === null ? 'none' : 'max' : maxSetting === null ? 'min' : 'both'
    const options = { useGrouping: false }
    return t('grinder.range.' + key, {
      min: minSetting?.toLocaleString(locale, options), max: maxSetting?.toLocaleString(locale, options),
    })
  }
  return <Layout title={t('grinders.title')}>
    <Link className="primary" to="/grinders/new" state={{ all }}>{t('grinder.add')}</Link>
    <button aria-pressed={all} onClick={() => show(!all)}>{t('common.showArchived')}</button>
    {notice && <p role="alert">{notice}</p>}
    <ul className="records">
      {rows.filter(row => all || !row.archivedAt).map(row => <li className="card" key={row.id}>
        <Link to={'/grinders/' + row.id + '/edit'} state={{ all }}>
          <strong>{row.name}</strong>
          {row.archivedAt && <Badge />}
          <span className="hint">{range(row)}</span>
        </Link>
        {row.archivedAt && <button disabled={busy} onClick={() => act(row)}>{t('common.unarchive')}</button>}
      </li>)}
    </ul>
    <Toast busy={busy} undo={act} />
  </Layout>
}

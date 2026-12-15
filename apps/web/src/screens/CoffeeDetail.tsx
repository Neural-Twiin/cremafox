import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useParams } from 'react-router'
import type { BagRow, CoffeeRow } from '../api/equipment'
import { Badge, Layout, Load } from '../equipment/Layout'
import { Toast } from '../equipment/Toast'
import { useArchiveActions } from '../equipment/use-archive-actions'
import { useSession } from '../session/session-context'

export function CoffeeDetail() {
  const { id } = useParams()
  return <Load key={id} read={client => client.read('coffees', id!)}>{data => <Detail initial={data} />}</Load>
}

function Detail({ initial }: { initial: CoffeeRow & { bags: BagRow[] } }) {
  const { t } = useTranslation()
  const { locale } = useSession()
  const [coffee, set] = useState<typeof initial | undefined>(initial)
  const { act, notice, busy } = useArchiveActions((_, result) => {
    set(current => current && result && 'roaster' in result ? { ...current, ...result } : undefined)
  })
  const calendar = new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeZone: 'UTC' })
  const date = (day: string) => calendar.format(new Date(day + 'T00:00:00Z'))
  return <Layout title={coffee?.name ?? t('coffees.title')}>
    {notice && <p role="alert">{notice}</p>}
    {coffee && <>
      <div className="card">
        <strong>{coffee.roaster}</strong>
        {coffee.archivedAt && <Badge />}
        <dl>{(['origin','process','roastLevel'] as const).map(key => coffee[key] &&
          <div key={key}><dt>{t('coffee.' + key)}</dt><dd>{coffee[key]}</dd></div>)}</dl>
        <Link to={'/coffees/' + coffee.id + '/edit'}>{t('common.edit')}</Link>
      </div>
      <h2>{t('coffee.bags')}</h2>
      <ul className="records">
        {coffee.bags.map(bag => <li className="card" key={bag.id}>
          <Link to={'/bags/' + bag.id + '/edit'}>
            <strong>{t('bag.label')}</strong>
            {bag.archivedAt && <Badge />}
            {bag.openedDate && <span>{t('bagDetail.opened', { date: date(bag.openedDate) })}</span>}
            {bag.roastDate && <span>{t('bagDetail.roasted', { date: date(bag.roastDate) })}</span>}
          </Link>
        </li>)}
      </ul>
      <button disabled={busy} onClick={() => act(coffee)}>{t(coffee.archivedAt ? 'common.unarchive' : 'common.archive')}</button>
      {!coffee.archivedAt && <p className="hint">{t('archive.coffeeNote')}</p>}
    </>}
    <Toast busy={busy} undo={act} />
  </Layout>
}

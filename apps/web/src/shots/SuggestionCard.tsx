import { useEffect,useRef,useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link,Navigate,useNavigate,useParams } from 'react-router'
import { Layout,Load } from '../equipment/Layout'
import { useSession } from '../session/session-context'
import { shots,type Detail } from './api'
import { BagActions } from './BagActions'
import { Scores } from './BagShots'
import { suggestionView } from './suggestion-view'

export function SuggestionCard({ saved }: { saved?: Detail }) {
  const { shotId } = useParams()
  const { api,active } = useSession()
  const [revision,set] = useState(0)
  const [changed,warn] = useState(false)
  const [first] = useState(saved)
  const client = shots(api,active!.id)
  function reload(conflict = false) { warn(conflict); set(n => n+1) }
  return <Load initial={!revision && first?.id === shotId ? first : undefined} key={shotId!+revision} read={() => client.read(shotId!)}>
    {shot => <Card shot={shot} changed={changed} reload={reload} />}
  </Load>
}
function Card({ shot,changed,reload }: { shot: Detail,changed: boolean,reload: (conflict?: boolean) => void }) {
  const { locale } = useSession()
  const { t } = useTranslation()
  const heading = useRef<HTMLHeadingElement>(null)
  const navigate = useNavigate()
  const v = suggestionView(shot,locale)
  useEffect(() => heading.current?.focus(),[])
  if (!v) return <Navigate replace to={'/shots/'+shot.id+'/rate'} />
  return <Layout title={t('sugg.title')} back={() => navigate('/bags/'+shot.bagId)}>
    {changed && <p role="alert">{t('sugg.changedMeanwhile')}</p>}
    <div role="status" className="suggestion">
      <h2 tabIndex={-1} ref={heading}>{t(v.headline)}</h2>
      {v.change && <strong>{t(v.change.key,{ ...v.change })}</strong>}
      <p>{t(v.reason,v.params)}</p>
      {v.reversed && <p>{t(v.reversed)}</p>}
      {v.unavailable && <p>{t(v.unavailable.key,{ which: v.unavailable.which })}</p>}
      {v.older && <p>{t(v.older)}</p>}
    </div>
    <BagActions bag={shot.bag} actions={v} reload={reload} />
    <Scores shot={shot} />
    <Link to={'/shots/'+shot.id+'/rate'}>{t('sugg.editRating')}</Link>
    <Link className="plain" to="/">{t('common.done')}</Link>
  </Layout>
}

import { useNavigate, useParams } from 'react-router'
import { Editor } from '../equipment/Editor'
import { Load } from '../equipment/Layout'

export function GrinderForm() {
  const { id } = useParams()
  const navigate = useNavigate()
  return id ? <Load key={id} back={() => navigate('/grinders')} read={client => client.read('grinders', id)}>
    {row => <Editor initial={row} />}
  </Load> : <Editor />
}

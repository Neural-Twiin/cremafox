import { useNavigate, useParams } from 'react-router'
import { Load } from '../equipment/Layout'
import { Editor } from '../equipment/Editor'

export function BagForm() {
  const { id } = useParams()
  const navigate = useNavigate()
  return <Load key={id} back={() => navigate('/coffees')}
    read={client => Promise.all([client.read('bags', id!), client.list('coffees', true)])}>
    {([row, coffees]) => <Editor initial={row} coffees={coffees} />}
  </Load>
}

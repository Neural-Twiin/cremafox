import { useNavigate, useParams } from 'react-router'
import { Load } from '../equipment/Layout'
import { Editor } from '../equipment/Editor'

export function CoffeeForm() {
  const { id } = useParams()
  const navigate = useNavigate()
  return <Load key={id} back={() => navigate('/coffees')} read={client => client.read('coffees', id!)}>
    {row => <Editor initial={row} />}
  </Load>
}

import { GrinderForm } from './screens/GrinderForm'
import { GrinderList } from './screens/GrinderList'
import { Notifications } from './equipment/Toast'
import './equipment/equipment.css'
import { Navigate, Route, Routes } from 'react-router'
import { NotSetUp } from './screens/NotSetUp'
import { PersonForm } from './screens/PersonForm'
import { PersonPicker } from './screens/PersonPicker'
import { BrewHome } from './screens/BrewHome'
import { BagForm } from './screens/BagForm'
import { CoffeeList } from './screens/CoffeeList'
import { CoffeeForm } from './screens/CoffeeForm'
import { CoffeeDetail } from './screens/CoffeeDetail'
import { OpenBag } from './screens/OpenBag'
import { SignIn } from './screens/SignIn'
import { Unreachable } from './screens/Unreachable'
import { PersonMismatchNotice } from './session/PersonMismatchNotice'
import { SessionExpiredDialog } from './session/SessionExpiredDialog'
import { SessionContext, useController, useSession } from './session/session-context'

function Screens() {
  const { phase } = useSession()
  switch (phase) {
    case 'loading': return <main aria-busy="true" />
    case 'setup': return <NotSetUp />
    case 'unreachable': return <Unreachable />
    case 'signin': return <SignIn />
    case 'first': return <PersonForm />
    case 'picker': return <Routes>
      <Route path="/people/new" element={<PersonForm />} />
      <Route path="*" element={<PersonPicker />} />
    </Routes>
    case 'active': return <Notifications><Routes>
      <Route path="/" element={<BrewHome />} />
      <Route path="/coffees" element={<CoffeeList />} />
      <Route path="/coffees/:id" element={<CoffeeDetail />} />
      <Route path="/coffees/:id/edit" element={<CoffeeForm />} />
      <Route path="/bags/new" element={<OpenBag />} />
      <Route path="/bags/:id/edit" element={<BagForm />} />
      <Route path="/grinders" element={<GrinderList />} />
      <Route path="/grinders/new" element={<GrinderForm />} />
      <Route path="/grinders/:id/edit" element={<GrinderForm />} />
      <Route path="/settings" element={<PersonForm />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes></Notifications>
  }
}

export function App() {
  const session = useController()
  return <SessionContext value={session}>
    <Screens />
    {session.expired && <SessionExpiredDialog />}
    {session.mismatch && <PersonMismatchNotice />}
  </SessionContext>
}

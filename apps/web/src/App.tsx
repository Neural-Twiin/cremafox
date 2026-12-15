import { Navigate, Route, Routes } from 'react-router'
import { NotSetUp } from './screens/NotSetUp'
import { PersonForm } from './screens/PersonForm'
import { PersonPicker } from './screens/PersonPicker'
import { Placeholder } from './screens/Placeholder'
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
    case 'active': return <Routes>
      <Route path="/" element={<Placeholder screen="home" />} />
      <Route path="/coffees" element={<Placeholder screen="coffees" />} />
      <Route path="/grinders" element={<Placeholder screen="grinders" />} />
      <Route path="/settings" element={<PersonForm />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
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

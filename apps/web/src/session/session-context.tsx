import { destination,type Target,type Pending } from '../favourites/favourite-submission'
import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { ApiError, client, errorKey, unauthorized, type Profile, type Session } from '../api/client'
import { applyLanguage, deviceLanguage } from '../i18n/language'
import { decideStart, read } from './decide-start'
import { remember, remembered } from './remembered'
import { selectPerson, type Outcome } from './select-person'

type Phase = 'loading' | 'setup' | 'unreachable' | 'signin' | 'first' | 'picker' | 'active'
type Caller = 'boot' | 'picker' | 'activation' | 'dialog'
type Notice = { key: string, name?: string, retry?: () => Promise<void> }
const publicApi = client()
const lastId = 'crema.lastPersonId'

export function useController() {
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const [phase, setPhase] = useState<Phase>('loading')
  const [device, setDevice] = useState(deviceLanguage)
  const [household, setHousehold] = useState('')
  const [people, setPeople] = useState<Profile[]>([])
  const [active, setActive] = useState<Profile>()
  const [created, setCreated] = useState<Profile>()
  const [previous, setPrevious] = useState<{ profile: Profile, path: string }>()
  const [notice, setNotice] = useState<Notice>()
  const [expired, setExpired] = useState(false)
  const [mismatch, setMismatch] = useState(false)
  const [busy, setBusy] = useState(false)
  const [api] = useState(() => client(() => {
    setPrevious(undefined)
    setExpired(true)
    setNotice(undefined)
  }))
  const [interrupted,setInterrupted] = useState<{ target: Target, pending?: Pending }>()
  // BrowserRouter can commit navigation after the profile update. Keep the old
  // route unmounted until the selected person's destination is in place.
  const [returningTo,setReturningTo] = useState<string>()
  useLayoutEffect(() => {
    if (pathname === returningTo) setReturningTo(undefined)
  },[pathname,returningTo])
  const revision = useRef(0)
  const locale = active?.language ?? device
  useLayoutEffect(() => applyLanguage(locale), [locale])

  function toggle() {
    const next = device === 'fr' ? 'en' : 'fr'
    remember('crema.deviceLanguage', next)
    setDevice(next)
  }

  function go(next: Phase, path?: string) {
    setPhase(next)
    setNotice(undefined)
    setCreated(undefined)
    if (next !== 'active') setActive(undefined)
    if (path) void navigate(path, { replace: true })
  }

  function signedOut(next: 'signin' | 'setup') {
    setPrevious(undefined)
    setExpired(false)
    setInterrupted(undefined)
    setPeople([])
    setHousehold('')
    go(next, next === 'signin' ? '/sign-in' : '/')
  }

  function open(profile: Profile, path = '/') {
    setPrevious(undefined)
    setExpired(false)
    setActive(profile)
    remember(lastId, profile.id)
    if (interrupted) {
      path = destination(interrupted.target,profile.id)
      setReturningTo(path)
      if (interrupted.target.personId !== profile.id) setInterrupted(undefined)
    }
    go('active', path)
  }

  async function showPicker(message?: Notice, allowFirst = false) {
    setBusy(true)
    try {
      const list = await api.people()
      setPeople(list)
      if (allowFirst && !list.length) go('first', '/people/new')
      else go('picker', '/people')
      setNotice(message)
    } catch (error) {
      if (!unauthorized(error)) setNotice({ key: errorKey(error), retry: () => showPicker(message, allowFirst) })
    } finally {
      setBusy(false)
    }
  }

  async function choose(target: Profile, caller: Caller, retryRead?: () => Promise<Outcome>) {
    setBusy(true)
    const booting = caller === 'boot'
    const result = await (retryRead ? retryRead() :
      selectPerson(booting ? publicApi : api, target.id, revision.current))
    setBusy(false)
    if ('revision' in result) revision.current = result.revision
    if (result.kind === 'selected') {
      if (caller === 'dialog' && !created) {
        setExpired(false)
        setNotice(undefined)
      } else open(target)
      return
    }
    setPrevious(undefined)
    if (result.kind === 'unauthorized') {
      if (booting) signedOut('signin')
      return
    }
    if (result.kind === 'readFailed') {
      if (booting) go('unreachable')
      setNotice({ key: 'error.session_unknown', retry: () => choose(target, caller, result.retry) })
      return
    }
    if (result.kind === 'notFound') {
      if (booting) {
        remember(lastId, null)
        await boot({ ...sessionForBoot.current!, activePersonId: null }, true)
      } else {
        setExpired(false)
        go('picker', '/people')
        await showPicker({ key: 'error.person_not_found' }, caller === 'activation')
      }
      return
    }
    const key = result.uncertain ? 'error.switch_unconfirmed' : 'error.selection_changed'
    if (caller === 'dialog' || caller === 'activation') {
      setNotice({ key: caller === 'activation' ? 'person.activateFailed' : key,
        name: target.displayName, retry: () => choose(target, caller) })
    } else {
      go('picker', '/people')
      setNotice({ key, name: target.displayName })
    }
  }

  const sessionForBoot = useRef<Session>(null)
  async function boot(login?: Session, ignoreMemory = false) {
    go('loading')
    setMismatch(false)
    const health = login ? { kind: 'ok', data: { status: 'ok' } } as const : await read(publicApi.health)
    const session = login ? { kind: 'ok', data: login } as const
      : health.kind === 'ok' && health.data.status === 'ok' ? await read(publicApi.session) : undefined
    const people = session?.kind === 'ok' ? await read(publicApi.people) : undefined
    const start = decideStart({ health, session, people, rememberedPersonId: ignoreMemory ? null : remembered(lastId) })
    if ('session' in start) {
      sessionForBoot.current = start.session
      revision.current = start.session.selectionRevision
      setHousehold(start.session.household.name)
      setPeople(start.people)
    }
    if ('clearRemembered' in start && start.clearRemembered) remember(lastId, null)
    switch (start.kind) {
      case 'unreachable': return go('unreachable')
      case 'setup': case 'signin': return signedOut(start.kind)
      case 'active': return open(start.target, /^\/(grinders|coffees|bags|shots)(\/|$)/.test(pathname) ? pathname : '/')
      case 'select': return choose(start.target, 'boot')
      case 'picker': return go('picker', '/people')
      case 'first': return go('first', '/people/new')
    }
  }

  // Only an actual return from Add needs a fresh list. The initial history
  // entry can also be a POP, and another list read would erase boot errors.
  const lastPath = useRef(pathname)
  useLayoutEffect(() => {
    if (phase === 'picker' && lastPath.current === '/people/new' && pathname === '/people') {
      // Back abandons activation before the list read, which can itself return 401.
      go('picker')
      void showPicker()
    }
    lastPath.current = pathname
  }, [pathname])

  const started = useRef(false)
  useEffect(() => {
    if (!started.current) {
      started.current = true
      void boot()
    }
  }, [])

  async function signedIn(login: Session) {
    if (!expired) return boot(login)
    setPrevious(undefined)
    revision.current = login.selectionRevision
    if (interrupted) {
      setExpired(false)
      go('picker','/people')
      return showPicker()
    }
    const bound = created ?? active
    if (bound) return choose(bound, 'dialog')
    setExpired(false)
    if (pathname === '/people') await showPicker()
  }

  async function logout() {
    setBusy(true)
    try {
      await api.logout()
      signedOut('signin')
    } catch (error) {
      if (unauthorized(error)) signedOut('signin')
      else setNotice({ key: errorKey(error), retry: logout })
    } finally {
      setBusy(false)
    }
  }

  function switchPerson() {
    if (active) setPrevious({ profile: active, path: pathname })
    go('picker', '/people')
    return showPicker()
  }

  async function back() {
    if (!previous) return
    setBusy(true)
    try {
      const session = await api.session()
      revision.current = session.selectionRevision
      if (session.activePersonId === previous.profile.id) {
        open(people.find(p => p.id === session.activePersonId) ?? previous.profile, previous.path)
      } else {
        setPrevious(undefined)
        setNotice({ key: 'error.selection_changed' })
      }
    } catch (error) {
      if (!unauthorized(error)) setNotice({ key: 'error.session_unknown' })
    } finally {
      setBusy(false)
    }
  }

  function personalError(error: unknown) {
    if (unauthorized(error)) return true
    if (!(error instanceof ApiError)) return false
    if (error.code === 'person_mismatch') setMismatch(true)
    else if (error.code === 'no_active_person') {
      go('picker', '/people')
      void showPicker()
    } else return false
    return true
  }

  return { api, phase: returningTo ? 'loading' as const : phase, active, created, expired, mismatch, locale, people, household, previous,
    busy, setBusy, notice, setNotice, toggle, boot, signedIn, signedOut, logout, switchPerson, back,
    showPicker, personalError, setActive, interrupted, setInterrupted,
    pick: (profile: Profile) => choose(profile, 'picker'),
    activate: (profile: Profile) => {
      setCreated(profile)
      return choose(profile, 'activation')
    },
  }
}

export const SessionContext = createContext<ReturnType<typeof useController> | null>(null)
export function useSession() {
  return useContext(SessionContext)!
}

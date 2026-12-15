import { useId, useState, type SubmitEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { ApiError, errorKey } from '../api/client'
import { useSession } from '../session/session-context'
import { TopBar } from '../shell/TopBar'

export function SignInForm() {
  const { t } = useTranslation()
  const { api, signedIn, signedOut, expired } = useSession()
  const [show, setShow] = useState(false)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const id = useId()
  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending) return
    const data = new FormData(event.currentTarget)
    setPending(true)
    setError('')
    try {
      await signedIn(await api.login(String(data.get('username')), String(data.get('password'))))
    } catch (failure) {
      if (failure instanceof ApiError && failure.code === 'not_set_up') signedOut('setup')
      else setError(failure instanceof ApiError && failure.code === 'invalid_credentials'
        ? 'error.invalid_credentials' : errorKey(failure))
    } finally {
      setPending(false)
    }
  }
  return <>
    {error && <div role="alert">{t(error)}</div>}
    <form method="post" onSubmit={submit} aria-label={t('signin.title')}>
      <div className="field">
        <label htmlFor={id}>{t('signin.username')}</label>
        <input id={id} name="username" autoComplete="username" autoCorrect="off" spellCheck={false}
          autoCapitalize="none" required autoFocus={expired} />
      </div>
      <div className="field">
        <label htmlFor={id + '-password'}>{t('signin.password')}</label>
        <div className="row">
          <input id={id + '-password'} type={show ? 'text' : 'password'} name="password"
            autoComplete="current-password" required />
          <button type="button" aria-pressed={show} onClick={() => setShow(!show)}>
            {t('signin.showPassword')}
          </button>
        </div>
      </div>
      <button className="primary" type="submit" aria-busy={pending} disabled={pending}>
        {t(error === 'error.network' ? 'common.tryAgain' : 'signin.submit')}
      </button>
    </form>
    <p className="hint">{t('signin.forgot')}</p>
  </>
}

export function SignIn() {
  const { t } = useTranslation()
  return <>
    <TopBar />
    <main>
      <h1>{t('signin.title')}</h1>
      <SignInForm />
    </main>
  </>
}

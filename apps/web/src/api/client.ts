import type { FavouriteDetail } from '../favourites/api'
import type { Person, ValidationIssue } from '@crema/domain'

export type Profile = Pick<Person, 'id' | 'displayName' | 'language'>
export type Preferences = Pick<Person, 'displayName' | 'language' | 'targetRatio' | 'targetTimeMinS' | 'targetTimeMaxS'>
export type Selection = { activePersonId: string | null, selectionRevision: number }
export type Session = Selection & { household: { name: string } }
export type Health = { status: 'ok' | 'setup_required' }
export class NetworkError extends Error {}
export class ApiError extends Error {
  constructor(readonly status: number, readonly code: string, readonly messageKey = 'error.' + code,
    readonly details: { issues?: ValidationIssue[], current?: FavouriteDetail | null, coffeeId?: string, which?: 'bag' | 'grinder' } = {}) {
    super(code)
  }
}

export function unauthorized(error: unknown) {
  return error instanceof ApiError && error.status === 401
}

export function errorKey(error: unknown) {
  return error instanceof NetworkError ? 'error.network' : 'error.unexpected'
}

export function client(onExpired?: () => void) {
  async function request<T>(path: string, method = 'GET', body?: object, headers?: Record<string, string>,
    successStatuses?: number[]): Promise<T> {
    try {
      const response = await fetch(path, {
        method, credentials: 'same-origin', signal: AbortSignal.timeout(15000),
        headers: body ? { 'Content-Type': 'application/json', ...headers } : headers,
        body: JSON.stringify(body),
      })
      if (response.ok && successStatuses && !successStatuses.includes(response.status)) {
        throw new NetworkError('Unexpected success status ' + response.status)
      }
      if (response.status === 204) return undefined as T
      if (response.status === 401 && !path.startsWith('/api/auth/')) onExpired?.()
      const data = await response.json().catch(() => null)
      if (path === '/healthz' && data?.status === 'setup_required') return data
      if (!response.ok) {
        const error = data?.error
        throw new ApiError(response.status, error?.code ?? 'unexpected', error?.messageKey, error?.details)
      }
      if (!data || (path === '/healthz' && data.status !== 'ok')) throw new NetworkError()
      return data
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new NetworkError('Request failed', { cause: error })
    }
  }

  const personal = (id: string) => ({ 'X-Crema-Person': id })
  return {
    request,
    health: () => request<Health>('/healthz'),
    login: (username: string, password: string) => request<Session>('/api/auth/login', 'POST', { username, password }),
    logout: () => request<void>('/api/auth/logout', 'POST', {}),
    session: () => request<Session>('/api/session'),
    people: () => request<Profile[]>('/api/people'),
    create: (draft: Preferences, key: string) =>
      request<Profile>('/api/people', 'POST', draft, { 'Idempotency-Key': key }),
    select: (personId: string, expectedRevision: number) =>
      request<Selection>('/api/session/person', 'POST', { personId, expectedRevision }),
    me: (id: string) => request<Person>('/api/me', 'GET', undefined, personal(id)),
    save: (id: string, draft: Preferences) => request<Person>('/api/me', 'PATCH', draft, personal(id)),
  }
}
export type Client = ReturnType<typeof client>

import { ApiError, unauthorized, type Client } from '../api/client'

export type Outcome =
  | { kind: 'selected', revision: number }
  | { kind: 'unauthorized' } | { kind: 'notFound' }
  | { kind: 'notSelected', activePersonId: string | null, revision: number, uncertain: boolean }
  | { kind: 'readFailed', retry: () => Promise<Outcome> }

export async function selectPerson(api: Pick<Client, 'select' | 'session'>, target: string,
  expectedRevision: number): Promise<Outcome> {
  try {
    const result = await api.select(target, expectedRevision)
    return { kind: 'selected', revision: result.selectionRevision }
  } catch (error) {
    if (unauthorized(error)) return { kind: 'unauthorized' }
    if (error instanceof ApiError && error.status === 404) return { kind: 'notFound' }
    const uncertain = !(error instanceof ApiError && error.code === 'selection_changed')
    async function reconcile(): Promise<Outcome> {
      try {
        const { activePersonId, selectionRevision: revision } = await api.session()
        return activePersonId === target ? { kind: 'selected', revision }
          : { kind: 'notSelected', activePersonId, revision, uncertain }
      } catch (failure) {
        return unauthorized(failure) ? { kind: 'unauthorized' } : { kind: 'readFailed', retry: reconcile }
      }
    }
    return reconcile()
  }
}

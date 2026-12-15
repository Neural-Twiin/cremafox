import { unauthorized, type Health, type Profile, type Session } from '../api/client'

type Read<T> = { kind: 'ok', data: T } | { kind: 'unauthorized' | 'failed' }
export async function read<T>(request: () => Promise<T>): Promise<Read<T>> {
  try {
    return { kind: 'ok', data: await request() }
  } catch (error) {
    return { kind: unauthorized(error) ? 'unauthorized' : 'failed' }
  }
}

type Inputs = {
  health: Read<Health>
  session?: Read<Session>
  people?: Read<Profile[]>
  rememberedPersonId: string | null
}

export function decideStart({ health, session, people, rememberedPersonId }: Inputs) {
  if (health.kind !== 'ok') return { kind: 'unreachable' } as const
  if (health.data.status === 'setup_required') return { kind: 'setup' } as const
  if (session?.kind === 'unauthorized' || people?.kind === 'unauthorized') return { kind: 'signin' } as const
  if (session?.kind !== 'ok' || people?.kind !== 'ok') return { kind: 'unreachable' } as const
  const active = session.data.activePersonId
  const target = people.data.find(p => p.id === (active ?? rememberedPersonId))
  const context = { session: session.data, people: people.data }
  if (active && !target) return { kind: 'unreachable' } as const
  if (target) return { kind: active ? 'active' : 'select', target, ...context } as const
  return { kind: people.data.length ? 'picker' : 'first', clearRemembered: rememberedPersonId !== null,
    ...context } as const
}

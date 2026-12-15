import { execFileSync } from 'node:child_process'
import { setTimeout as delay } from 'node:timers/promises'

export function docker(...args: string[]) {
  return execFileSync('docker', args, { encoding: 'utf8' }).trim()
}

export async function waitForHealth(url: string) {
  const deadline = Date.now() + 15000
  while (true) {
    try {
      return await fetch(url + '/healthz', { signal: AbortSignal.timeout(1000) })
    } catch (error) {
      if (Date.now() >= deadline) throw error
      await delay(100)
    }
  }
}

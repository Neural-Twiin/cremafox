import IntlMessageFormat from 'intl-messageformat'
import en from './locales/en.json'
import fr from './locales/fr.json'

export type Code = keyof typeof en
type Params = Record<string, string | number>
export function say(code: Code, params: Params = {}) {
  return [en, fr].map((messages, i) =>
    `[${code}] ${new IntlMessageFormat(messages[code], i ? 'fr' : 'en').format(params)}`
  ).join('\n')
}

export class StartupError extends Error {
  constructor(readonly code: Code, readonly params: Params = {}) {
    super(say(code, params))
  }
}

export function errorCode(error: unknown) {
  return String((error as NodeJS.ErrnoException)?.code ?? 'unknown')
}

export function report(error: unknown, fallback: 'server.failed' | 'cli.failed') {
  console.error(error instanceof StartupError ? error.message : say(fallback, { reason: errorCode(error) }))
  process.exitCode = error instanceof StartupError && error.code === 'cli.usage' ? 2 : 1
}

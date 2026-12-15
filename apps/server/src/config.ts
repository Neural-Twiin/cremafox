import { StartupError } from './i18n'

export function loadConfig(env: NodeJS.ProcessEnv) {
  const secret = env.SESSION_SECRET
  if (!secret || [...secret].length < 32) throw new StartupError('config.session_secret_missing')
  const port = env.PORT ?? '3000'
  if (!/^\d+$/.test(port) || Number(port) < 1 || Number(port) > 65535) {
    throw new StartupError('config.port_invalid')
  }
  return { secret, port: Number(port) }
}

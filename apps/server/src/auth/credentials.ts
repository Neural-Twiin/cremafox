import { StartupError } from '../i18n'

export function validUser(raw: string) {
  const name = raw.trim()
  return name && [...name].length <= 64 && !/\p{Cc}/u.test(name) ? name : null
}

export function validatePassword(password: string) {
  if (!password) throw new StartupError('password.empty')
  if (/[\r\n]/.test(password)) throw new StartupError('password.multiline')
  const length = [...password].length
  if (length < 12 || length > 1024) throw new StartupError('password.length')
  return password
}

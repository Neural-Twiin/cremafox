import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto'

const params = { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 }
const prefix = `scrypt$${params.N}$${params.r}$${params.p}$`
function derive(password: string, salt: Buffer) {
  return new Promise<Buffer>((resolve, reject) => {
    scrypt(password, salt, 32, params, (error, key) => error ? reject(error) : resolve(key))
  })
}

export async function hashPassword(password: string) {
  const salt = randomBytes(16)
  const key = await derive(password, salt)
  return prefix + salt.toString('base64') + '$' + key.toString('base64')
}

export async function verifyPassword(password: string, stored?: string) {
  const [, , , , salt, key] = stored?.split('$') ?? []
  if (stored !== undefined && (!stored.startsWith(prefix) || !salt || !key)) {
    throw new Error('Invalid stored password format')
  }
  const actual = await derive(password, salt ? Buffer.from(salt, 'base64') : Buffer.alloc(16))
  return timingSafeEqual(actual, key ? Buffer.from(key, 'base64') : Buffer.alloc(32)) && !!stored
}

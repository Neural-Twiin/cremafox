import type { MiddlewareHandler } from 'hono'
import type { Env } from '../auth/session'
import { ApiError } from './errors'

export const body: MiddlewareHandler<Env> = async (c, next) => {
  if (['GET','HEAD','OPTIONS'].includes(c.req.method)) return next()
  if (c.req.header('Content-Type')?.split(';')[0]?.trim().toLowerCase() !== 'application/json') {
    throw new ApiError('unsupported_media_type')
  }
  const reader = c.req.raw.body?.getReader()
  if (!reader) throw new ApiError('invalid_json')
  const chunks: Uint8Array[] = []
  let bytes = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    bytes += value.byteLength
    if (bytes > 16384) {
      void reader.cancel()
      throw new ApiError('payload_too_large')
    }
    chunks.push(value)
  }
  try {
    const data = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks)))
    if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error()
    c.set('body', data)
  } catch {
    throw new ApiError('invalid_json')
  }
  return next()
}

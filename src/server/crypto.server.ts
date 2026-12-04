import '@tanstack/react-start/server-only'
import { createHash, timingSafeEqual } from 'node:crypto'

export function hashAuthKey(authKey: string): string {
  return createHash('sha256').update(Buffer.from(authKey, 'base64')).digest('hex')
}

export function safeEqual(a: string, b: string): boolean {
  const left = createHash('sha256').update(a).digest()
  const right = createHash('sha256').update(b).digest()
  return timingSafeEqual(left, right)
}

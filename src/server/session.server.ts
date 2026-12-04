import '@tanstack/react-start/server-only'
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto'
import { deleteCookie, getCookie, setCookie } from '@tanstack/react-start/server'
import { env, isProduction } from './env.server'

const SHORT_TTL = 60 * 60 * 12
const REMEMBER_TTL = 60 * 60 * 24 * 30

export type Session = { sid: string; exp: number; remember: boolean }

const cookieName = () => (isProduction() ? '__Host-encript' : 'encript_session')

function sign(payload: string): string {
  return createHmac('sha256', env().SESSION_SECRET).update(payload).digest('base64url')
}

function encode(session: Session): string {
  const payload = Buffer.from(JSON.stringify(session)).toString('base64url')
  return `${payload}.${sign(payload)}`
}

function decode(token: string): Session | null {
  const [payload, signature] = token.split('.')
  if (!payload || !signature) return null
  const expected = Buffer.from(sign(payload))
  const given = Buffer.from(signature)
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null
  try {
    const session = JSON.parse(Buffer.from(payload, 'base64url').toString()) as Session
    if (typeof session.exp !== 'number' || session.exp * 1000 < Date.now()) return null
    return { ...session, remember: session.remember === true }
  } catch {
    return null
  }
}

export function readSession(): Session | null {
  const token = getCookie(cookieName())
  return token ? decode(token) : null
}

export function startSession({ remember }: { remember: boolean }): void {
  const ttl = remember ? REMEMBER_TTL : SHORT_TTL
  const session: Session = {
    sid: randomBytes(16).toString('base64url'),
    exp: Math.floor(Date.now() / 1000) + ttl,
    remember,
  }
  setCookie(cookieName(), encode(session), {
    httpOnly: true,
    secure: isProduction(),
    sameSite: 'strict',
    path: '/',
    maxAge: ttl,
  })
}

export function endSession(): void {
  deleteCookie(cookieName(), { path: '/', secure: isProduction(), httpOnly: true, sameSite: 'strict' })
}

export function readSessionFromRequest(request: Request): Session | null {
  const header = request.headers.get('cookie') ?? ''
  const name = cookieName()
  for (const part of header.split(';')) {
    const [key, ...rest] = part.trim().split('=')
    if (key === name) return decode(rest.join('='))
  }
  return null
}

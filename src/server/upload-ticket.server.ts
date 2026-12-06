import '@tanstack/react-start/server-only'
import { createHmac } from 'node:crypto'
import { env } from './env.server'

const TICKET_LIFETIME = 60 * 60 * 1000

export type UploadTicket = { url: string | null; ticket: string | null; expiresAt: number }

export function uploadUrl(): string | null {
  const value = process.env.UPLOAD_URL
  if (!value) return null
  try {
    const url = new URL(value)
    return url.protocol === 'https:' ? url.href : null
  } catch {
    return null
  }
}

export function ticketKey(): Buffer {
  return createHmac('sha256', Buffer.from(env().VAULT_KEY_SECRET, 'base64url')).update('gole-photos/upload-ticket/v1').digest()
}

export function issueUploadTicket(): UploadTicket {
  const url = uploadUrl()
  const expiresAt = Date.now() + TICKET_LIFETIME
  if (!url) return { url: null, ticket: null, expiresAt }
  const payload = Buffer.from(JSON.stringify({ exp: expiresAt })).toString('base64url')
  const signature = createHmac('sha256', ticketKey()).update(payload).digest('base64url')
  return { url, ticket: `${payload}.${signature}`, expiresAt }
}

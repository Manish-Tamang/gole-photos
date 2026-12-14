const MAGIC = [0x45, 0x4e, 0x43, 0x01]
const IV_LENGTH = 12
const TAG_LENGTH = 16
const CHUNK_SIZE = 3 * 1024 * 1024
const MAX_BLOB_BYTES = CHUNK_SIZE + MAGIC.length + IV_LENGTH + TAG_LENGTH

const encoder = new TextEncoder()
let ticketKey = null

function json(body, status, headers) {
  return Response.json(body, { status, headers: { ...headers, 'Cache-Control': 'no-store' } })
}

function fromBase64Url(value) {
  const base64 = value.replace(/-/g, '+').replace(/_/g, '/')
  const binary = atob(base64 + '='.repeat((4 - (base64.length % 4)) % 4))
  return Uint8Array.from(binary, (char) => char.charCodeAt(0))
}

async function verify(ticket, secret) {
  const [payload, signature] = ticket.split('.')
  if (!payload || !signature || !secret) return false
  ticketKey ??= await crypto.subtle.importKey('raw', fromBase64Url(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['verify'])
  let valid = false
  try {
    valid = await crypto.subtle.verify('HMAC', ticketKey, fromBase64Url(signature), encoder.encode(payload))
  } catch {
    return false
  }
  if (!valid) return false
  try {
    const { exp } = JSON.parse(new TextDecoder().decode(fromBase64Url(payload)))
    return typeof exp === 'number' && exp > Date.now()
  } catch {
    return false
  }
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get('Origin')
    const allowed = (env.ALLOWED_ORIGINS ?? '').split(',').map((value) => value.trim()).filter(Boolean)
    const cors = origin && allowed.includes(origin) ? { 'Access-Control-Allow-Origin': origin, Vary: 'Origin' } : {}

    if (request.method === 'OPTIONS') {
      return new Response(null, {
        status: 204,
        headers: {
          ...cors,
          'Access-Control-Allow-Methods': 'POST',
          'Access-Control-Allow-Headers': 'Authorization, Content-Type',
          'Access-Control-Max-Age': '86400',
        },
      })
    }
    if (request.method !== 'POST') return json({ error: 'Method not allowed' }, 405, cors)
    if (origin && !cors['Access-Control-Allow-Origin']) return json({ error: 'Origin not allowed' }, 403, cors)

    const ticket = (request.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '')
    if (!(await verify(ticket, env.TICKET_KEY))) return json({ error: 'Upload ticket expired' }, 401, cors)
    if (request.headers.get('Content-Type') !== 'application/octet-stream') {
      return json({ error: 'Expected application/octet-stream' }, 415, cors)
    }
    if (Number(request.headers.get('Content-Length') ?? 0) > MAX_BLOB_BYTES) return json({ error: 'Blob too large' }, 413, cors)

    const bytes = new Uint8Array(await request.arrayBuffer())
    if (bytes.length > MAX_BLOB_BYTES) return json({ error: 'Blob too large' }, 413, cors)
    if (bytes.length < MAGIC.length + IV_LENGTH + TAG_LENGTH || MAGIC.some((byte, index) => bytes[index] !== byte)) {
      return json({ error: 'Blob is not encrypted' }, 422, cors)
    }

    const target = new URL(
      `https://${env.SANITY_PROJECT_ID}.api.sanity.io/v${env.SANITY_API_VERSION}/assets/files/${env.SANITY_DATASET}`,
    )
    target.searchParams.set('filename', `${crypto.randomUUID()}.bin`)
    const response = await fetch(target, {
      method: 'POST',
      headers: { Authorization: `Bearer ${env.SANITY_TOKEN}`, 'Content-Type': 'application/octet-stream' },
      body: bytes,
    })
    if (!response.ok) {
      console.error('Sanity upload failed', response.status, (await response.text().catch(() => '')).slice(0, 300))
      return json({ error: 'Storage is busy, try again' }, response.status === 429 ? 429 : 502, cors)
    }
    const body = await response.json().catch(() => null)
    const assetId = body?.document?._id
    if (typeof assetId !== 'string') return json({ error: 'Storage did not return an id' }, 502, cors)
    return json({ assetId }, 200, cors)
  },
}

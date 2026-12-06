import { randomUUID } from 'node:crypto'
import { createFileRoute } from '@tanstack/react-router'
import { hasMagic } from '#/lib/crypto/cipher'
import { MAX_BLOB_BYTES } from '#/lib/protocol'
import { sanity } from '#/server/sanity.server'
import { allowedUser } from '#/server/auth.server'

const json = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } })

async function readCapped(request: Request, limit: number): Promise<Uint8Array | null> {
  if (!request.body) return null
  const reader = request.body.getReader()
  const parts: Uint8Array[] = []
  let size = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    size += value.byteLength
    if (size > limit) {
      await reader.cancel()
      return null
    }
    parts.push(value)
  }
  const out = new Uint8Array(size)
  let offset = 0
  for (const part of parts) {
    out.set(part, offset)
    offset += part.byteLength
  }
  return out
}

export const Route = createFileRoute('/api/blob')({
  server: {
    handlers: {
      POST: async ({ request }) => {
        if (!(await allowedUser(request.headers))) return json({ error: 'Not signed in' }, 401)
        if (request.headers.get('content-type') !== 'application/octet-stream') {
          return json({ error: 'Expected application/octet-stream' }, 415)
        }
        const declared = Number(request.headers.get('content-length') ?? 0)
        if (declared > MAX_BLOB_BYTES) return json({ error: 'Blob too large' }, 413)

        const bytes = await readCapped(request, MAX_BLOB_BYTES)
        if (!bytes) return json({ error: 'Blob too large or empty' }, 413)
        if (!hasMagic(bytes)) return json({ error: 'Blob is not encrypted' }, 422)

        try {
          const asset = await sanity().assets.upload('file', Buffer.from(bytes), {
            filename: `${randomUUID()}.bin`,
            contentType: 'application/octet-stream',
          })
          return json({ assetId: asset._id })
        } catch (error) {
          console.error('Blob upload to Sanity failed', error)
          const status = (error as { statusCode?: number }).statusCode
          return json({ error: 'Storage is busy, try again' }, status === 429 ? 429 : 502)
        }
      },
    },
  },
})

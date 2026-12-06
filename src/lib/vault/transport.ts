import { discardAssets, getUploadTicket } from '#/server/functions/items'

class RetryableError extends Error {}

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

export async function withRetry<T>(run: () => Promise<T>, retryable: (error: unknown) => boolean, signal?: AbortSignal): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await run()
    } catch (error) {
      if (signal?.aborted || attempt >= 3 || !retryable(error)) throw error
      await pause(1000 * 2 ** attempt + Math.random() * 500)
    }
  }
}

export function uploadBlob(bytes: Uint8Array<ArrayBuffer>, signal?: AbortSignal): Promise<string> {
  return withRetry(
    () => sendBlob(bytes, signal),
    (error) => error instanceof RetryableError || (error instanceof TypeError && !signal?.aborted),
    signal,
  )
}

type Ticket = { url: string | null; ticket: string | null; expiresAt: number }

let ticket: Promise<Ticket> | null = null

function currentTicket(refresh = false): Promise<Ticket> {
  if (refresh) ticket = null
  ticket ??= getUploadTicket().catch((error: unknown) => {
    ticket = null
    throw error
  })
  return ticket.then((value) => {
    if (value.expiresAt - Date.now() > 5 * 60 * 1000) return value
    ticket = null
    return currentTicket()
  })
}

async function sendBlob(bytes: Uint8Array<ArrayBuffer>, signal?: AbortSignal, refreshed = false): Promise<string> {
  const upload = await currentTicket().catch((): Ticket => ({ url: null, ticket: null, expiresAt: 0 }))
  const direct = upload.url !== null && upload.ticket !== null
  const response = await fetch(direct ? upload.url! : '/api/blob', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/octet-stream',
      ...(direct ? { Authorization: `Bearer ${upload.ticket}` } : {}),
    },
    body: bytes,
    credentials: direct ? 'omit' : 'same-origin',
    signal,
  })
  if (direct && response.status === 401 && !refreshed) {
    await currentTicket(true)
    return sendBlob(bytes, signal, true)
  }
  const body = (await response.json().catch(() => ({}))) as { assetId?: string; error?: string }
  if (response.status === 429 || response.status >= 500) {
    throw new RetryableError(body.error ?? `Upload failed (${response.status})`)
  }
  if (!response.ok || !body.assetId) throw new Error(body.error ?? `Upload failed (${response.status})`)
  return body.assetId
}

export async function downloadBlob(url: string, signal?: AbortSignal): Promise<Uint8Array<ArrayBuffer>> {
  const response = await fetch(url, { signal, credentials: 'omit', referrerPolicy: 'no-referrer' })
  if (!response.ok) throw new Error(`Download failed (${response.status})`)
  return new Uint8Array(await response.arrayBuffer())
}

export async function discard(assetIds: string[]): Promise<void> {
  if (assetIds.length === 0) return
  await discardAssets({ data: { assetIds } }).catch(() => undefined)
}

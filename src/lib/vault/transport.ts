import { discardAssets } from '#/server/functions/items'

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

async function sendBlob(bytes: Uint8Array<ArrayBuffer>, signal?: AbortSignal): Promise<string> {
  const response = await fetch('/api/blob', {
    method: 'POST',
    headers: { 'Content-Type': 'application/octet-stream' },
    body: bytes,
    credentials: 'same-origin',
    signal,
  })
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

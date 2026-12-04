import { discardAssets } from '#/server/functions/items'

export async function uploadBlob(bytes: Uint8Array<ArrayBuffer>, signal?: AbortSignal): Promise<string> {
  const response = await fetch('/api/blob', {
    method: 'POST',
    headers: { 'Content-Type': 'application/octet-stream' },
    body: bytes,
    credentials: 'same-origin',
    signal,
  })
  const body = (await response.json().catch(() => ({}))) as { assetId?: string; error?: string }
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

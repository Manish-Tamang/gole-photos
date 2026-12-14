import { decryptFile, isVideo, type DecryptedItem } from './decrypt'

type Entry = {
  promise: Promise<string>
  controller: AbortController
  url: string | null
  progress: number
  listeners: Set<(progress: number) => void>
}

const MAX_ENTRIES = 8
const MAX_PRELOAD_BYTES = 40_000_000
const entries = new Map<string, Entry>()

function touch(id: string, entry: Entry) {
  entries.delete(id)
  entries.set(id, entry)
  while (entries.size > MAX_ENTRIES) {
    const oldest = entries.keys().next().value
    if (oldest === undefined) break
    drop(oldest)
  }
}

function drop(id: string) {
  const entry = entries.get(id)
  if (!entry) return
  entries.delete(id)
  entry.controller.abort()
  entry.listeners.clear()
  if (entry.url) URL.revokeObjectURL(entry.url)
}

export function cachedFull(id: string): string | null {
  return entries.get(id)?.url ?? null
}

export function loadFull(photo: DecryptedItem, onProgress?: (progress: number) => void): Promise<string> {
  const id = photo.item.id
  let entry = entries.get(id)
  if (!entry) {
    const controller = new AbortController()
    const created: Entry = {
      controller,
      url: null,
      progress: 0,
      listeners: new Set(),
      promise: Promise.resolve(''),
    }
    created.promise = decryptFile(
      photo,
      (done, total) => {
        created.progress = done / total
        for (const listener of created.listeners) listener(created.progress)
      },
      controller.signal,
    ).then(
      (blob) => {
        const url = URL.createObjectURL(blob)
        if (entries.get(id) !== created) {
          URL.revokeObjectURL(url)
          throw new DOMException('Evicted', 'AbortError')
        }
        created.url = url
        created.listeners.clear()
        return url
      },
      (error: unknown) => {
        if (entries.get(id) === created) entries.delete(id)
        throw error
      },
    )
    entry = created
  }
  touch(id, entry)
  if (onProgress) {
    onProgress(entry.progress)
    if (!entry.url) entry.listeners.add(onProgress)
  }
  return entry.promise
}

export function stopProgress(id: string, onProgress: (progress: number) => void) {
  entries.get(id)?.listeners.delete(onProgress)
}

export function preloadFull(photo: DecryptedItem | undefined) {
  if (!photo || isVideo(photo) || photo.meta.size > MAX_PRELOAD_BYTES) return
  if (entries.has(photo.item.id)) return
  loadFull(photo).catch(() => undefined)
}

export function forgetFull(id: string) {
  drop(id)
}

export function clearFullCache() {
  for (const id of [...entries.keys()]) drop(id)
}

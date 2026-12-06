import { useEffect, useState } from 'react'
import { decryptThumbnail, type DecryptedItem } from '#/lib/vault/decrypt'

const cache = new Map<string, Promise<string | null>>()
const ready = new Map<string, string>()

export function peekThumbnail(id: string): string | null {
  return ready.get(id) ?? null
}

function loadThumbnail(photo: DecryptedItem): Promise<string | null> {
  const cached = cache.get(photo.item.id)
  if (cached) return cached
  const pending = decryptThumbnail(photo)
    .then((blob) => {
      if (!blob) return null
      const url = URL.createObjectURL(blob)
      if (cache.get(photo.item.id) === pending) ready.set(photo.item.id, url)
      else URL.revokeObjectURL(url)
      return url
    })
    .catch(() => {
      cache.delete(photo.item.id)
      return null
    })
  cache.set(photo.item.id, pending)
  return pending
}

export function clearThumbnailCache(): void {
  for (const pending of cache.values()) void pending.then((url) => url && URL.revokeObjectURL(url))
  cache.clear()
  ready.clear()
}

export function forgetThumbnail(id: string): void {
  const pending = cache.get(id)
  cache.delete(id)
  ready.delete(id)
  void pending?.then((url) => url && URL.revokeObjectURL(url))
}

export function useThumbnail(photo: DecryptedItem, enabled: boolean): string | null {
  const [url, setUrl] = useState<string | null>(() => peekThumbnail(photo.item.id))

  useEffect(() => {
    if (!enabled) return
    const known = peekThumbnail(photo.item.id)
    if (known) {
      setUrl(known)
      return
    }
    let active = true
    void loadThumbnail(photo).then((result) => active && setUrl(result))
    return () => {
      active = false
    }
  }, [photo, enabled])

  return url
}

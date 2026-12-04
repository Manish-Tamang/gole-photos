import { useEffect, useState } from 'react'
import { decryptThumbnail, type DecryptedItem } from '#/lib/vault/decrypt'

const cache = new Map<string, Promise<string | null>>()

function loadThumbnail(photo: DecryptedItem): Promise<string | null> {
  const cached = cache.get(photo.item.id)
  if (cached) return cached
  const pending = decryptThumbnail(photo)
    .then((blob) => (blob ? URL.createObjectURL(blob) : null))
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
}

export function forgetThumbnail(id: string): void {
  const pending = cache.get(id)
  cache.delete(id)
  void pending?.then((url) => url && URL.revokeObjectURL(url))
}

export function useThumbnail(photo: DecryptedItem, enabled: boolean): string | null {
  const [url, setUrl] = useState<string | null>(null)

  useEffect(() => {
    if (!enabled) return
    let active = true
    void loadThumbnail(photo).then((result) => active && setUrl(result))
    return () => {
      active = false
    }
  }, [photo, enabled])

  return url
}

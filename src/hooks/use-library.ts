import { useCallback, useEffect, useState } from 'react'
import { errorMessage } from '#/lib/format'
import { SESSION_EXPIRED, type VaultItem } from '#/lib/protocol'
import { capturedAt, openItem, sealFlags, type DecryptedItem } from '#/lib/vault/decrypt'
import { deleteItem, listItems, setItemFlags } from '#/server/functions/items'
import { forgetThumbnail } from './use-thumbnail'
import { useVault } from './use-vault'

const byCaptureDate = (a: DecryptedItem, b: DecryptedItem) =>
  capturedAt(b) - capturedAt(a) || (a.meta.name < b.meta.name ? 1 : a.meta.name > b.meta.name ? -1 : 0)

async function openAll(items: VaultItem[], masterKey: CryptoKey) {
  const results = await Promise.allSettled(items.map((item) => openItem(item, masterKey)))
  const photos: DecryptedItem[] = []
  let failed = 0
  for (const result of results) {
    if (result.status === 'fulfilled') photos.push(result.value)
    else failed++
  }
  return { photos, failed }
}

export function useLibrary(masterKey: CryptoKey) {
  const { expire } = useVault()
  const [photos, setPhotos] = useState<DecryptedItem[]>([])
  const [failed, setFailed] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const handleError = useCallback(
    (err: unknown, fallback: string) => {
      const message = errorMessage(err, fallback)
      if (message === SESSION_EXPIRED) expire()
      else setError(message)
    },
    [expire],
  )

  useEffect(() => {
    let cancelled = false
    void (async () => {
      setLoading(true)
      setError(null)
      let all: DecryptedItem[] = []
      let failures = 0
      let before: { createdAt: string; id: string } | null = null
      try {
        for (;;) {
          const page: { items: VaultItem[]; hasMore: boolean } = await listItems({ data: { before } })
          const opened = await openAll(page.items, masterKey)
          if (cancelled) return
          all = [...all, ...opened.photos].sort(byCaptureDate)
          failures += opened.failed
          setPhotos(all)
          setFailed(failures)
          const last: VaultItem | undefined = page.items.at(-1)
          if (!page.hasMore || !last) break
          before = { createdAt: last.createdAt, id: last.id }
        }
      } catch (err) {
        if (!cancelled) handleError(err, 'Could not load your library')
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [masterKey, handleError])

  const add = useCallback(
    async (item: VaultItem) => {
      const photo = await openItem(item, masterKey)
      setPhotos((current) => [photo, ...current].sort(byCaptureDate))
    },
    [masterKey],
  )

  const remove = useCallback(
    async (ids: string[]) => {
      const removed: string[] = []
      try {
        for (const id of ids) {
          await deleteItem({ data: { id } })
          removed.push(id)
          forgetThumbnail(id)
        }
      } catch (err) {
        handleError(err, 'Could not delete')
        throw err
      } finally {
        const gone = new Set(removed)
        setPhotos((current) => current.filter((photo) => !gone.has(photo.item.id)))
      }
    },
    [handleError],
  )

  const setFavorite = useCallback(
    async (photo: DecryptedItem, favorite: boolean) => {
      const flags = { ...photo.flags, favorite }
      const sealed = await sealFlags(photo, flags)
      setPhotos((current) =>
        current.map((entry) =>
          entry.item.id === photo.item.id ? { ...entry, flags, item: { ...entry.item, flags: sealed } } : entry,
        ),
      )
      try {
        await setItemFlags({ data: { id: photo.item.id, flags: sealed } })
      } catch (err) {
        setPhotos((current) => current.map((entry) => (entry.item.id === photo.item.id ? photo : entry)))
        handleError(err, 'Could not update favorite')
      }
    },
    [handleError],
  )

  return { photos, failed, loading, error, add, remove, setFavorite }
}

import { useCallback, useEffect, useRef, useState } from 'react'
import { errorMessage } from '#/lib/format'
import { SESSION_EXPIRED, type ItemFlags, type VaultItem } from '#/lib/protocol'
import { capturedAt, normalizeFlags, openItem, sealFlags, type DecryptedItem } from '#/lib/vault/decrypt'
import { albumsOf, cleanAlbumName } from '#/lib/views'
import { deleteItem, listItems, setItemFlags } from '#/server/functions/items'
import { forgetFull } from '#/lib/vault/full-cache'
import { forgetThumbnail } from './use-thumbnail'
import { useVault } from './use-vault'

const byCaptureDate = (a: DecryptedItem, b: DecryptedItem) =>
  capturedAt(b) - capturedAt(a) || (a.meta.name < b.meta.name ? 1 : a.meta.name > b.meta.name ? -1 : 0)

const sameFlags = (a: ItemFlags, b: ItemFlags) => JSON.stringify(normalizeFlags(a)) === JSON.stringify(normalizeFlags(b))

async function inBatches<T>(items: T[], size: number, run: (item: T) => Promise<void>) {
  let next = 0
  await Promise.all(
    Array.from({ length: Math.min(size, items.length) }, async () => {
      while (next < items.length) await run(items[next++]!)
    }),
  )
}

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
  const latest = useRef<DecryptedItem[]>([])
  latest.current = photos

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
          forgetFull(id)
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

  const updateFlags = useCallback(
    async (ids: Iterable<string>, update: (flags: ItemFlags) => ItemFlags, fallback: string) => {
      const wanted = new Set(ids)
      const targets = latest.current.filter((photo) => wanted.has(photo.item.id))
      const changes: Array<{ before: DecryptedItem; after: DecryptedItem }> = []
      for (const photo of targets) {
        const flags = normalizeFlags(update(photo.flags))
        if (sameFlags(flags, photo.flags)) continue
        const sealed = await sealFlags(photo, flags)
        changes.push({ before: photo, after: { ...photo, flags, item: { ...photo.item, flags: sealed } } })
      }
      if (!changes.length) return
      const optimistic = new Map(changes.map(({ after }) => [after.item.id, after]))
      setPhotos((current) => current.map((entry) => optimistic.get(entry.item.id) ?? entry))
      const failed = new Map<string, DecryptedItem>()
      let lastError: unknown = null
      await inBatches(changes, 4, async ({ before, after }) => {
        try {
          await setItemFlags({ data: { id: after.item.id, flags: after.item.flags! } })
        } catch (err) {
          failed.set(before.item.id, before)
          lastError = err
        }
      })
      if (failed.size) {
        setPhotos((current) => current.map((entry) => failed.get(entry.item.id) ?? entry))
        handleError(lastError, fallback)
        throw lastError
      }
    },
    [handleError],
  )

  const setFavorite = useCallback(
    (ids: Iterable<string>, favorite: boolean) => updateFlags(ids, (flags) => ({ ...flags, favorite }), 'Could not update favorites'),
    [updateFlags],
  )

  const setArchived = useCallback(
    (ids: Iterable<string>, archived: boolean) => updateFlags(ids, (flags) => ({ ...flags, archived }), 'Could not update archive'),
    [updateFlags],
  )

  const moveToBin = useCallback(
    (ids: Iterable<string>) => {
      const now = Date.now()
      return updateFlags(ids, (flags) => ({ ...flags, trashedAt: now }), 'Could not move to bin')
    },
    [updateFlags],
  )

  const restore = useCallback(
    (ids: Iterable<string>) => updateFlags(ids, (flags) => ({ ...flags, trashedAt: null }), 'Could not restore'),
    [updateFlags],
  )

  const addToAlbum = useCallback(
    async (ids: Iterable<string>, album: string) => {
      const name = cleanAlbumName(album)
      if (!name) return
      await updateFlags(ids, (flags) => ({ ...flags, albums: [...(flags.albums ?? []), name] }), 'Could not add to album')
    },
    [updateFlags],
  )

  const removeFromAlbum = useCallback(
    (ids: Iterable<string>, album: string) =>
      updateFlags(ids, (flags) => ({ ...flags, albums: (flags.albums ?? []).filter((name) => name !== album) }), 'Could not remove from album'),
    [updateFlags],
  )

  const renameAlbum = useCallback(
    async (from: string, to: string) => {
      const name = cleanAlbumName(to)
      if (!name || name === from) return
      const members = latest.current.filter((photo) => albumsOf(photo).includes(from)).map((photo) => photo.item.id)
      await updateFlags(
        members,
        (flags) => ({ ...flags, albums: (flags.albums ?? []).map((entry) => (entry === from ? name : entry)) }),
        'Could not rename album',
      )
    },
    [updateFlags],
  )

  const deleteAlbum = useCallback(
    (album: string) =>
      removeFromAlbum(
        latest.current.filter((photo) => albumsOf(photo).includes(album)).map((photo) => photo.item.id),
        album,
      ),
    [removeFromAlbum],
  )

  return {
    photos,
    failed,
    loading,
    error,
    add,
    remove,
    setFavorite,
    setArchived,
    moveToBin,
    restore,
    addToAlbum,
    removeFromAlbum,
    renameAlbum,
    deleteAlbum,
  }
}

import { aad, openBytes, openJson, sealJson, unwrapFileKey } from '#/lib/crypto'
import type { ItemFlags, ItemMeta, VaultItem } from '#/lib/protocol'
import { dateFromName } from './dates'
import { downloadBlob } from './transport'

export type DecryptedItem = {
  item: VaultItem
  meta: ItemMeta
  flags: ItemFlags
  fileKey: CryptoKey
}

const DEFAULT_FLAGS: ItemFlags = { favorite: false }

export async function openItem(item: VaultItem, masterKey: CryptoKey): Promise<DecryptedItem> {
  const fileKey = await unwrapFileKey(item.key, masterKey, item.id)
  const meta = await openJson<ItemMeta>(fileKey, item.meta, aad.meta(item.id))
  const flags: Partial<ItemFlags> = item.flags
    ? await openJson<Partial<ItemFlags>>(fileKey, item.flags, aad.flags(item.id)).catch(() => ({}))
    : {}
  return { item, meta, flags: { ...flags, ...DEFAULT_FLAGS, favorite: flags.favorite === true }, fileKey }
}

export async function decryptThumbnail({ item, fileKey }: DecryptedItem, signal?: AbortSignal): Promise<Blob | null> {
  if (!item.thumb) return null
  const sealed = await downloadBlob(item.thumb, signal)
  return new Blob([await openBytes(fileKey, sealed, aad.thumb(item.id))], { type: 'image/webp' })
}

export function normalizeFlags(flags: ItemFlags): ItemFlags {
  const next: ItemFlags = { ...flags, favorite: flags.favorite === true }
  if (next.archived !== true) delete next.archived
  if (typeof next.trashedAt !== 'number') delete next.trashedAt
  const albums = Array.isArray(next.albums) ? [...new Set(next.albums.filter((name) => typeof name === 'string' && name.trim()))] : []
  if (albums.length) next.albums = albums
  else delete next.albums
  return next
}

export async function sealFlags({ item, fileKey }: DecryptedItem, flags: ItemFlags) {
  return sealJson(fileKey, flags, aad.flags(item.id))
}

export async function decryptFile(
  { item, meta, fileKey }: DecryptedItem,
  onProgress?: (done: number, total: number) => void,
  signal?: AbortSignal,
): Promise<Blob> {
  const count = item.chunks.length
  const parts: Blob[] = []
  for (let index = 0; index < count; index++) {
    const url = item.chunks[index]
    if (!url) throw new Error('Missing chunk')
    const sealed = await downloadBlob(url, signal)
    parts.push(new Blob([await openBytes(fileKey, sealed, aad.chunk(item.id, index, count))]))
    onProgress?.(index + 1, count)
  }
  const blob = new Blob(parts, { type: meta.type })
  if (blob.size !== meta.size) throw new Error('Decrypted size does not match')
  return blob
}

export function isVideo(photo: DecryptedItem): boolean {
  return photo.meta.kind ? photo.meta.kind === 'video' : photo.meta.type.startsWith('video/')
}

const nameDates = new WeakMap<ItemMeta, number | null>()

export function capturedAt(photo: DecryptedItem): number {
  if (photo.meta.takenAt) return photo.meta.takenAt
  let fromName = nameDates.get(photo.meta)
  if (fromName === undefined) {
    fromName = dateFromName(photo.meta.name)
    nameDates.set(photo.meta, fromName)
  }
  return fromName ?? (photo.meta.lastModified || Date.parse(photo.item.createdAt))
}

export function isHidden(photo: DecryptedItem): boolean {
  return photo.flags.archived === true || typeof photo.flags.trashedAt === 'number'
}

export function isTrashed(photo: DecryptedItem): boolean {
  return typeof photo.flags.trashedAt === 'number'
}

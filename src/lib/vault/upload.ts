import { aad, createFileKey, sealBytes, sealJson } from '#/lib/crypto'
import { CHUNK_SIZE, MAX_FILE_BYTES, type ItemMeta, type VaultItem } from '#/lib/protocol'
import { createItem } from '#/server/functions/items'
import { inspectMedia } from './media'
import { discard, uploadBlob, withRetry } from './transport'

export type UploadProgress = { uploaded: number; total: number }

export async function encryptAndUpload(
  file: File,
  masterKey: CryptoKey,
  onProgress: (progress: UploadProgress) => void,
  signal?: AbortSignal,
): Promise<VaultItem> {
  if (file.size === 0) throw new Error('File is empty')
  if (file.size > MAX_FILE_BYTES) throw new Error('File is too large')

  const id = crypto.randomUUID()
  const { fileKey, wrappedKey } = await createFileKey(masterKey, id)
  const media = await inspectMedia(file)
  const thumbnail = media.thumbnail

  const meta: ItemMeta = {
    name: file.name.slice(0, 255),
    type: file.type || 'application/octet-stream',
    size: file.size,
    lastModified: file.lastModified,
    width: media.width,
    height: media.height,
    kind: media.kind,
    takenAt: media.takenAt,
    duration: media.duration,
  }

  const count = Math.ceil(file.size / CHUNK_SIZE)
  const uploaded: string[] = []
  const total = file.size + (thumbnail?.size ?? 0)
  let progress = 0
  onProgress({ uploaded: 0, total })

  try {
    let thumbId: string | null = null
    if (thumbnail) {
      const sealed = await sealBytes(fileKey, await thumbnail.arrayBuffer(), aad.thumb(id))
      thumbId = await uploadBlob(sealed, signal)
      uploaded.push(thumbId)
      progress += thumbnail.size
      onProgress({ uploaded: progress, total })
    }

    const chunks: string[] = []
    for (let index = 0; index < count; index++) {
      signal?.throwIfAborted()
      const slice = file.slice(index * CHUNK_SIZE, (index + 1) * CHUNK_SIZE)
      const sealed = await sealBytes(fileKey, await slice.arrayBuffer(), aad.chunk(id, index, count))
      const assetId = await uploadBlob(sealed, signal)
      uploaded.push(assetId)
      chunks.push(assetId)
      progress += slice.size
      onProgress({ uploaded: progress, total })
    }

    const sealedMeta = await sealJson(fileKey, meta, aad.meta(id))
    return await withRetry(
      () => createItem({ data: { id, key: wrappedKey, meta: sealedMeta, thumb: thumbId, chunks } }),
      (error) => !(error instanceof Error && /already exists|not signed in|session expired|invalid/i.test(error.message)),
      signal,
    )
  } catch (error) {
    await discard(uploaded)
    throw error
  }
}

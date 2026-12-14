import { decryptFile, type DecryptedItem } from './decrypt'

export function saveBlob(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = name
  anchor.rel = 'noopener'
  document.body.append(anchor)
  anchor.click()
  anchor.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

export async function downloadPhotos(photos: DecryptedItem[]): Promise<void> {
  for (const photo of photos) saveBlob(await decryptFile(photo), photo.meta.name)
}

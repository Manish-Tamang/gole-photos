import { useCallback, useRef, useState } from 'react'
import { errorMessage } from '#/lib/format'
import type { VaultItem } from '#/lib/protocol'
import { mediaKind } from '#/lib/vault/media'
import { encryptAndUpload } from '#/lib/vault/upload'

const CONCURRENCY = 3

export type UploadTask = {
  id: string
  name: string
  size: number
  status: 'queued' | 'uploading' | 'done' | 'failed'
  progress: number
  error?: string
}

export function useUploads(masterKey: CryptoKey, onUploaded: (item: VaultItem) => Promise<void>) {
  const [tasks, setTasks] = useState<UploadTask[]>([])
  const queue = useRef<Array<{ id: string; file: File }>>([])
  const workers = useRef(0)

  const update = useCallback(
    (id: string, patch: Partial<UploadTask>) =>
      setTasks((current) => current.map((task) => (task.id === id ? { ...task, ...patch } : task))),
    [],
  )

  const work = useCallback(async () => {
    workers.current++
    try {
      for (let next = queue.current.shift(); next; next = queue.current.shift()) {
        const { id, file } = next
        update(id, { status: 'uploading' })
        try {
          const item = await encryptAndUpload(file, masterKey, ({ uploaded, total }) =>
            update(id, { progress: total ? uploaded / total : 0 }),
          )
          await onUploaded(item)
          update(id, { status: 'done', progress: 1 })
        } catch (error) {
          update(id, { status: 'failed', error: errorMessage(error, 'Upload failed') })
        }
      }
    } finally {
      workers.current--
    }
  }, [masterKey, onUploaded, update])

  const add = useCallback(
    (files: File[]) => {
      const media = files.filter((file) => mediaKind(file.type) !== null)
      if (media.length === 0) return
      const added = media.map((file) => ({ id: crypto.randomUUID(), file }))
      queue.current.push(...added)
      setTasks((current) => [
        ...current,
        ...added.map(({ id, file }) => ({ id, name: file.name, size: file.size, status: 'queued' as const, progress: 0 })),
      ])
      while (workers.current < CONCURRENCY && queue.current.length > 0) void work()
    },
    [work],
  )

  const clearFinished = useCallback(
    () => setTasks((current) => current.filter((task) => task.status === 'queued' || task.status === 'uploading')),
    [],
  )

  return { tasks, add, clearFinished }
}
